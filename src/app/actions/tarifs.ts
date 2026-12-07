"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/audit";
import { assertPlanFeature } from "@/lib/plans";
import {
  createServiceSchema,
  updateServiceSchema,
  type TarifState,
} from "@/lib/validations/tarifs";

export type { TarifState };

export async function createService(
  _prev: TarifState,
  formData: FormData,
): Promise<TarifState> {
  const user = await requireRole("structure_admin", "platform_admin", "cashier");
  if (!user.structureId) return { message: "Aucune structure associée." };
  try {
    await assertPlanFeature(user.structureId, "tarifs");
  } catch (e) {
    return { message: e instanceof Error ? e.message : "Fonctionnalité non disponible." };
  }

  if (user.role === "cashier") {
    const check = createServiceClient();
    const { data } = await check
      .from("structures")
      .select("cashier_can_manage_tarifs_tickets")
      .eq("id", user.structureId)
      .maybeSingle();
    if (data?.cashier_can_manage_tarifs_tickets !== true) {
      return { message: "Ajout/modification des tarifs tickets non autorisé." };
    }
  }

  const parsed = createServiceSchema.safeParse({
    name: formData.get("name"),
    price: formData.get("price"),
  });
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  // Insertion via service_role : la RLS réserve l'écriture à l'admin de
  // structure, mais le caissier agit pour le compte de sa structure vérifiée.
  const supabase = createServiceClient();
  const { error } = await supabase.from("services").insert({
    structure_id: user.structureId,
    name: parsed.data.name,
    price: parsed.data.price,
  });
  if (error) {
    // Index unique (structure, nom insensible à la casse) : message explicite
    // au lieu d'un échec opaque.
    if (error.code === "23505") return { message: "Un service porte déjà ce nom." };
    return { message: "Ajout impossible." };
  }
  await logAudit({
    structureId: user.structureId,
    userId: user.id,
    action: "service_created",
    details: { name: parsed.data.name, price: parsed.data.price },
  });

  revalidatePath("/tarifs");
  revalidatePath("/tickets/nouveau");
  return { success: true, message: "Service ajouté." };
}

export async function updateService(
  _prev: TarifState,
  formData: FormData,
): Promise<TarifState> {
  const user = await requireRole("structure_admin", "platform_admin", "cashier");
  if (user.structureId) {
    try {
      await assertPlanFeature(user.structureId, "tarifs");
    } catch (e) {
      return { message: e instanceof Error ? e.message : "Fonctionnalité non disponible." };
    }
  }

  if (user.role === "cashier") {
    if (!user.structureId) return { message: "Aucune structure associée." };
    const check = createServiceClient();
    const { data } = await check
      .from("structures")
      .select("cashier_can_manage_tarifs_tickets")
      .eq("id", user.structureId)
      .maybeSingle();
    if (data?.cashier_can_manage_tarifs_tickets !== true) {
      return { message: "Ajout/modification des tarifs tickets non autorisé." };
    }
  }

  const parsed = updateServiceSchema.safeParse({
    id: formData.get("id"),
    name: formData.get("name"),
    price: formData.get("price"),
  });
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }

  const supabase = createServiceClient();
  const query = supabase
    .from("services")
    .update({ name: parsed.data.name, price: parsed.data.price })
    .eq("id", parsed.data.id);
  const { data, error } = user.structureId
    ? await query.eq("structure_id", user.structureId).select("id")
    : await query.select("id");
  if (error?.code === "23505") {
    return { message: "Un autre service porte déjà ce nom." };
  }
  // Sans vérification du nombre de lignes, une mise à jour refusée (service
  // inexistant ou hors structure) renvoyait un faux succès.
  if (error || !data || data.length === 0) {
    return { message: "Modification impossible : service introuvable." };
  }
  await logAudit({
    structureId: user.structureId,
    userId: user.id,
    action: "service_updated",
    details: { service_id: parsed.data.id, name: parsed.data.name, price: parsed.data.price },
  });

  revalidatePath("/tarifs");
  revalidatePath("/tickets/nouveau");
  return { success: true, message: "Service modifié." };
}

export async function toggleService(formData: FormData): Promise<void> {
  const user = await requireRole("structure_admin", "platform_admin");
  if (!user.structureId) return;
  try {
    await assertPlanFeature(user.structureId, "tarifs");
  } catch {
    return;
  }

  const id = formData.get("id");
  const active = formData.get("active") === "true";
  const parsed = z.string().uuid().safeParse(id);
  if (!parsed.success) return;

  const supabase = await createClient();
  const { error } = await supabase
    .from("services")
    .update({ active })
    .eq("id", parsed.data)
    .eq("structure_id", user.structureId);
  if (error) {
    console.error("toggle_service", error.message, error.code);
    return;
  }
  await logAudit({
    structureId: user.structureId,
    userId: user.id,
    action: active ? "service_activated" : "service_deactivated",
    details: { service_id: parsed.data },
  });

  revalidatePath("/tarifs");
  revalidatePath("/tickets/nouveau");
}

export async function deleteService(
  _prev: TarifState,
  formData: FormData,
): Promise<TarifState> {
  const user = await requireRole("structure_admin", "platform_admin");
  if (!user.structureId) return { message: "Aucune structure associée." };
  try {
    await assertPlanFeature(user.structureId, "tarifs");
  } catch (e) {
    return { message: e instanceof Error ? e.message : "Fonctionnalité non disponible." };
  }

  const id = String(formData.get("id") ?? "");
  if (!id) return { message: "Service introuvable." };

  const supabase = await createClient();
  let service: { name: string; structure_id: string } | null = null;
  let client = supabase;
  try {
    const admin = createServiceClient();
    const { data } = await admin
      .from("services")
      .select("name, structure_id")
      .eq("id", id)
      .maybeSingle();
    if (data) {
      service = data;
      client = admin;
    }
  } catch {
    /* la clé service n'est pas disponible : on passe par la session utilisateur */
  }

  if (!service) {
    const { data } = await supabase
      .from("services")
      .select("name, structure_id")
      .eq("id", id)
      .maybeSingle();
    service = data;
  }

  if (!service || service.structure_id !== user.structureId) {
    return { message: "Service introuvable." };
  }

  // Un service déjà utilisé par un ticket ne peut pas être supprimé
  // physiquement (clé étrangère) : on l'archive pour qu'il disparaisse des
  // listes tout en conservant l'historique des tickets.
  const { data: used } = await client
    .from("tickets")
    .select("id")
    .eq("structure_id", user.structureId)
    .eq("service_id", id)
    .limit(1);
  const usedByTickets = Boolean(used && used.length > 0);

  let deleted = false;
  if (!usedByTickets) {
    // `.select("id")` est indispensable : sans policy DELETE, un delete refusé
    // par la RLS ne renvoie pas d'erreur mais supprime zéro ligne.
    const { data, error } = await client
      .from("services")
      .delete()
      .eq("id", id)
      .eq("structure_id", user.structureId)
      .select("id");
    if (!error && data && data.length > 0) {
      deleted = true;
    } else {
      // Repli sur la session utilisateur si la clé service a échoué.
      const retry = await supabase
        .from("services")
        .delete()
        .eq("id", id)
        .eq("structure_id", user.structureId)
        .select("id");
      deleted = !retry.error && Boolean(retry.data && retry.data.length > 0);
    }
  }

  if (!deleted) {
    const payload = { active: false, deleted_at: new Date().toISOString() };
    const { data, error } = await client
      .from("services")
      .update(payload)
      .eq("id", id)
      .eq("structure_id", user.structureId)
      .select("id");
    let archived = !error && Boolean(data && data.length > 0);
    if (!archived) {
      const retry = await supabase
        .from("services")
        .update(payload)
        .eq("id", id)
        .eq("structure_id", user.structureId)
        .select("id");
      archived = !retry.error && Boolean(retry.data && retry.data.length > 0);
    }
    if (!archived) return { message: "Suppression impossible." };
  }

  await logAudit({
    structureId: user.structureId,
    userId: user.id,
    action: "service_deleted",
    details: { service_id: id, name: service.name, archived: usedByTickets },
  });

  revalidatePath("/tarifs");
  revalidatePath("/tickets/nouveau");
  return {
    success: true,
    message: usedByTickets
      ? "Service supprimé. Il reste visible dans l’historique des tickets."
      : "Service supprimé.",
  };
}