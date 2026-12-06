"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { assertPlanFeature } from "@/lib/plans";

export type InvoiceState =
  | { errors?: Record<string, string[]>; message?: string; success?: boolean; invoiceId?: string }
  | undefined;

export async function createInvoice(
  _prev: InvoiceState,
  formData: FormData,
): Promise<InvoiceState> {
  const user = await requireRole("structure_admin", "cashier", "platform_admin");
  if (!user.structureId) return { message: "Aucune structure associée." };
  try {
    await assertPlanFeature(user.structureId, "factures");
  } catch (e) {
    return { message: e instanceof Error ? e.message : "Fonctionnalité non disponible." };
  }

  const patientName = String(formData.get("patient_name") ?? "").trim();
  const itemsJson = String(formData.get("items") ?? "[]");
  const discount = Number(formData.get("discount") ?? 0);
  const advance = Number(formData.get("advance") ?? 0);

  if (!patientName) return { message: "Nom du patient requis." };

  let items: { care_id?: string | null; care_name: string; quantity: number; unit_price: number; cotation?: string; indice?: string; texte_libre?: string; dents?: string }[];
  try {
    items = JSON.parse(itemsJson);
  } catch {
    return { message: "Lignes invalides." };
  }
  if (!Array.isArray(items) || items.length === 0 || items.length > 200) {
    return { message: "Au moins un soin requis (200 lignes maximum)." };
  }
  for (const it of items) {
    if (typeof it.care_name !== "string" || it.care_name.trim().length === 0 || it.care_name.length > 200) {
      return { message: "Désignation invalide." };
    }
    if (!Number.isInteger(it.quantity) || it.quantity < 1 || it.quantity > 1000) {
      return { message: "Quantité invalide." };
    }
    if (typeof it.unit_price !== "number" || it.unit_price < 0 || it.unit_price > 100000000) {
      return { message: "Prix invalide." };
    }
    if (it.care_id && !/^[0-9a-f-]{36}$/i.test(it.care_id)) {
      return { message: "Soin invalide." };
    }
    if (it.indice !== undefined && (typeof it.indice !== "string" || it.indice.length > 10)) {
      return { message: "Indice invalide (10 caractères maximum)." };
    }
    if (it.texte_libre !== undefined && (typeof it.texte_libre !== "string" || it.texte_libre.length > 200)) {
      return { message: "Texte libre invalide." };
    }
  }

  const supabase = await createClient();
  let { data, error } = await supabase.rpc("create_invoice", {
    p_patient_name: patientName,
    p_items: items,
    p_discount: discount,
    p_advance: advance,
    p_template_id: null, // le modèle par défaut est résolu par la base (0045)
  });

  // Tolérance si la migration 0037 (colonne cotation) n'est pas encore appliquée.
  if (error && /cotation|column/i.test(error.message ?? "")) {
    const fallbackItems = (items as Array<Record<string, unknown>>).map((item) => {
      const copy: Record<string, unknown> = { ...item };
      delete copy.cotation;
      return copy;
    });
    const retry = await supabase.rpc("create_invoice", {
      p_patient_name: patientName,
      p_items: fallbackItems,
      p_discount: discount,
      p_advance: advance,
      p_template_id: null,
    });
    data = retry.data;
    error = retry.error;
  }

  if (error) return { message: "Création impossible. Réessayez dans un instant." };

  revalidatePath("/factures");
  return { success: true, message: "Facture créée.", invoiceId: (data as { id: string }).id };
}

export async function cancelInvoice(
  _prev: InvoiceState,
  formData: FormData,
): Promise<InvoiceState> {
  const user = await requireRole("structure_admin", "cashier", "platform_admin");
  if (!user.structureId) return { message: "Aucune structure associée." };

  const id = String(formData.get("id") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  if (!id) return { message: "Facture introuvable." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_invoice", {
    p_invoice_id: id,
    p_reason: reason,
  });
  if (error) {
    console.error("cancel_invoice", error.message);
    if (error.message?.includes("réservée à")) {
      return { message: "Vous ne pouvez annuler que les factures que vous avez créées." };
    }
    return { message: "Annulation impossible." };
  }

  revalidatePath("/factures");
  revalidatePath(`/factures/${id}`);
  return { success: true, message: "Facture annulée." };
}

export async function registerInvoicePrint(formData: FormData): Promise<void> {
  await requireRole("structure_admin", "cashier", "platform_admin");
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const supabase = await createClient();
  await supabase.rpc("register_invoice_print", { p_invoice_id: id });
  revalidatePath(`/factures/${id}`);
}
