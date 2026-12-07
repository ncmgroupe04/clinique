"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type ResetTestDataState = {
  success?: boolean;
  message?: string;
};

type ResetSummary = {
  tickets?: number;
  invoices?: number;
  payments?: number;
};

const CONFIRMATION = "EFFACER";

export async function resetTestData(
  _prev: ResetTestDataState,
  formData: FormData,
): Promise<ResetTestDataState> {
  const user = await requireRole("structure_admin");
  if (!user.structureId) return { message: "Aucune structure associée." };

  const confirmation = String(formData.get("confirm") ?? "").trim().toUpperCase();
  if (confirmation !== CONFIRMATION) {
    return { message: `Saisissez ${CONFIRMATION} pour confirmer.` };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("reset_structure_test_data");
  if (error) {
    return { message: "Réinitialisation impossible." };
  }

  const summary = (data ?? {}) as ResetSummary;
  for (const path of [
    "/reglages",
    "/tableau",
    "/tickets",
    "/tickets/historique",
    "/tickets/nouveau",
    "/factures",
    "/caisse",
    "/rapports",
    "/journal",
  ]) {
    revalidatePath(path);
  }

  return {
    success: true,
    message: `Réinitialisation terminée : ${summary.tickets ?? 0} ticket(s), ${
      summary.invoices ?? 0
    } facture(s) et ${summary.payments ?? 0} paiement(s) supprimés.`,
  };
}
