"use server";

import { revalidatePath } from "next/cache";
import { logAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";

/**
 * Ouvre ou ferme la lecture des données cliniques (examens, carnets) aux
 * caissiers. Réservé au propriétaire de la structure ; par défaut fermé.
 */
export async function updateCashierClinicalAccess(formData: FormData): Promise<void> {
  const user = await requireRole("structure_admin");
  if (!user.structureId) return;

  const enabled = formData.get("enabled") === "true";

  const supabase = createServiceClient();
  const { error } = await supabase
    .from("structures")
    .update({ cashier_clinical_access: enabled })
    .eq("id", user.structureId);

  if (error) {
    console.error("cashier_clinical_access", error.message);
    return;
  }

  await logAudit({
    structureId: user.structureId,
    userId: user.id,
    action: enabled ? "cashier_clinical_access_enabled" : "cashier_clinical_access_disabled",
    details: { enabled },
  });

  revalidatePath("/reglages");
  revalidatePath("/patients");
  revalidatePath("/examens");
  revalidatePath("/examens/historique");
  revalidatePath("/", "layout");
}
