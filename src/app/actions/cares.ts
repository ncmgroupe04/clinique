"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/audit";
import { assertPlanFeature } from "@/lib/plans";
import * as z from "zod";

const careSchema = z.object({
  name: z.string().min(1, "Nom requis.").max(200).trim(),
  price: z.coerce.number().int().min(0, "Prix invalide."),
  unit: z.enum(["unité", "nuit", "jour", "séance"]).optional().default("unité"),
  category: z.string().trim().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Catégorie invalide.").optional().default("intervention"),
  cotation: z.string().trim().max(50).regex(/^[A-Za-z0-9][A-Za-z0-9 -]*$/, "Cotation invalide (lettres et chiffres).").optional().or(z.literal("")),
});

export type CareState =
  | { errors?: Record<string, string[]>; message?: string; success?: boolean }
  | undefined;

async function categoryExists(structureId: string, slug: string): Promise<boolean> {
  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from("care_categories")
    .select("slug")
    .eq("structure_id", structureId)
    .eq("slug", slug)
    .eq("active", true)
    .maybeSingle();
  // Table/colonne indisponible = refus sûr, pas d'échec ouvert.
  if (error) return false;
  return Boolean(data);
}

export async function createCare(
  _prev: CareState,
  formData: FormData,
): Promise<CareState> {
  const user = await requireRole("structure_admin", "platform_admin", "cashier");
  if (!user.structureId) return { message: "Aucune structure associée." };
  try {
    await assertPlanFeature(user.structureId, "soins");
  } catch (e) {
    return { message: e instanceof Error ? e.message : "Fonctionnalité non disponible." };
  }

  if (user.role === "cashier") {
    const check = createServiceClient();
    const { data } = await check
      .from("structures")
      .select("cashier_can_manage_tarifs_soins")
      .eq("id", user.structureId)
      .maybeSingle();
    if (data?.cashier_can_manage_tarifs_soins !== true) {
      return { message: "Ajout/modification des tarifs soins non autorisé." };
    }
  }

  const parsed = careSchema.safeParse({
    name: formData.get("name"),
    price: formData.get("price"),
    unit: formData.get("unit") ?? undefined,
    category: formData.get("category") ?? undefined,
    cotation: formData.get("cotation") ?? undefined,
  });
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  if (!(await categoryExists(user.structureId, parsed.data.category))) {
    return { message: "Catégorie invalide ou inactive." };
  }

  // Insertion via service_role : la RLS réserve normalement l'écriture à
  // l'admin de structure, mais le caissier agit ici pour le compte de sa
  // structure, vérifiée ci-dessus.
  const supabase = createServiceClient();
  let { error } = await supabase.from("cares").insert({
    structure_id: user.structureId,
    name: parsed.data.name,
    price: parsed.data.price,
    unit: parsed.data.unit,
    category: parsed.data.category,
    cotation: parsed.data.cotation || null,
  });
  if (error && /cotation|column/i.test(error.message ?? "")) {
    const retry = await supabase.from("cares").insert({
      structure_id: user.structureId,
      name: parsed.data.name,
      price: parsed.data.price,
      unit: parsed.data.unit,
      category: parsed.data.category,
    });
    error = retry.error;
  }
  if (error) {
    console.error("create_care", error.message, error.code, error.details);
    return { message: "Création impossible." };
  }
  await logAudit({
    structureId: user.structureId,
    userId: user.id,
    action: "care_created",
    details: { name: parsed.data.name, price: parsed.data.price },
  });

  revalidatePath("/soins");
  return { success: true, message: "Soin ajouté." };
}

export async function updateCare(
  _prev: CareState,
  formData: FormData,
): Promise<CareState> {
  const user = await requireRole("structure_admin", "platform_admin", "cashier");
  if (!user.structureId) return { message: "Aucune structure associée." };

  if (user.role === "cashier") {
    const check = createServiceClient();
    const { data } = await check
      .from("structures")
      .select("cashier_can_manage_tarifs_soins")
      .eq("id", user.structureId)
      .maybeSingle();
    if (data?.cashier_can_manage_tarifs_soins !== true) {
      return { message: "Ajout/modification des tarifs soins non autorisé." };
    }
  }

  const id = String(formData.get("id") ?? "");
  const parsed = careSchema.safeParse({
    name: formData.get("name"),
    price: formData.get("price"),
    unit: formData.get("unit") ?? undefined,
    category: formData.get("category") ?? undefined,
    cotation: formData.get("cotation") ?? undefined,
  });
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  if (!(await categoryExists(user.structureId, parsed.data.category))) {
    return { message: "Catégorie invalide ou inactive." };
  }

  // Un soin déjà facturé ne peut pas être renommé : les lignes de facture
  // conservent son ancien nom et la protection anti-suppression serait contournée.
  const supabase = createServiceClient();
  const { data: existing } = await supabase
    .from("cares")
    .select("name")
    .eq("id", id)
    .eq("structure_id", user.structureId)
    .maybeSingle();
  if (!existing) return { message: "Soin introuvable." };
  if (existing.name !== parsed.data.name) {
    const { data: used } = await supabase
      .from("invoice_items")
      .select("id, invoices!inner(structure_id)")
      .eq("care_name", existing.name)
      .eq("invoices.structure_id", user.structureId)
      .limit(1);
    if (used && used.length > 0) {
      return { message: "Ce soin a déjà été facturé : son nom ne peut plus être modifié." };
    }
  }

  let { error } = await supabase
    .from("cares")
    .update({ name: parsed.data.name, price: parsed.data.price, unit: parsed.data.unit, category: parsed.data.category, cotation: parsed.data.cotation || null })
    .eq("id", id)
    .eq("structure_id", user.structureId);
  if (error && /cotation|column/i.test(error.message ?? "")) {
    const retry = await supabase
      .from("cares")
      .update({ name: parsed.data.name, price: parsed.data.price, unit: parsed.data.unit, category: parsed.data.category })
      .eq("id", id)
      .eq("structure_id", user.structureId);
    error = retry.error;
  }
  if (error) return { message: "Mise à jour impossible." };
  await logAudit({
    structureId: user.structureId,
    userId: user.id,
    action: "care_updated",
    details: { care_id: id, name: parsed.data.name, price: parsed.data.price },
  });

  revalidatePath("/soins");
  return { success: true, message: "Soin modifié." };
}

export async function toggleCare(formData: FormData): Promise<void> {
  const user = await requireRole("structure_admin", "platform_admin");
  if (!user.structureId) return;
  const id = String(formData.get("id") ?? "");
  const active = formData.get("active") === "true";
  if (!id) return;

  const supabase = await createClient();
  const { error } = await supabase
    .from("cares")
    .update({ active })
    .eq("id", id)
    .eq("structure_id", user.structureId);
  if (error) {
    console.error("toggle_care", error.message, error.code);
    return;
  }
  await logAudit({
    structureId: user.structureId,
    userId: user.id,
    action: active ? "care_activated" : "care_deactivated",
    details: { care_id: id },
  });
  revalidatePath("/soins");
}

export async function deleteCare(
  _prev: { message?: string; success?: boolean },
  formData: FormData,
): Promise<{ message?: string; success?: boolean }> {
  const user = await requireRole("structure_admin", "platform_admin");
  if (!user.structureId) return { message: "Aucune structure associée." };

  const id = String(formData.get("id") ?? "");
  if (!id) return { message: "Soin introuvable." };

  const supabase = await createClient();
  const admin = createServiceClient();
  const { data: care } = await admin
    .from("cares")
    .select("name, structure_id")
    .eq("id", id)
    .maybeSingle();
  if (!care || care.structure_id !== user.structureId) {
    return { message: "Soin introuvable." };
  }

  // Ne pas supprimer un soin déjà utilisé dans une facture.
  // Le client de service contourne la RLS : le filtre sur la structure est
  // appliqué explicitement via la jointure ci-dessous.
  const { data: used } = await admin
    .from("invoice_items")
    .select("id, invoices!inner(structure_id)")
    .eq("care_name", care.name)
    .eq("invoices.structure_id", user.structureId)
    .limit(1);
  if (used && used.length > 0) {
    return { message: "Ce soin a déjà été facturé : désactivez-le plutôt." };
  }

  const { error } = await supabase.from("cares").delete().eq("id", id);
  if (error) return { message: "Suppression impossible." };
  await logAudit({
    structureId: user.structureId,
    userId: user.id,
    action: "care_deleted",
    details: { care_id: id, name: care.name },
  });

  revalidatePath("/soins");
  return { success: true };
}
