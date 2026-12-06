"use server";

import { revalidatePath } from "next/cache";
import { logAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";

const CASHIER_TARIFS_FIELDS = [
  "cashier_can_manage_tarifs_soins",
  "cashier_can_manage_tarifs_tickets",
] as const;

type CashierTarifsField = (typeof CASHIER_TARIFS_FIELDS)[number];

function isCashierTarifsField(value: string): value is CashierTarifsField {
  return (CASHIER_TARIFS_FIELDS as readonly string[]).includes(value);
}

export async function updateCashierTarifsAccess(formData: FormData): Promise<void> {
  const user = await requireRole("structure_admin");
  if (!user.structureId) return;

  const field = String(formData.get("field") ?? "");
  if (!isCashierTarifsField(field)) return;
  const enabled = formData.get("enabled") === "true";

  const supabase = createServiceClient();
  const { error } =
    field === "cashier_can_manage_tarifs_soins"
      ? await supabase
          .from("structures")
          .update({ cashier_can_manage_tarifs_soins: enabled })
          .eq("id", user.structureId)
      : await supabase
          .from("structures")
          .update({ cashier_can_manage_tarifs_tickets: enabled })
          .eq("id", user.structureId);

  if (error) {
    console.error("cashier_tarifs_access", error.message);
    return;
  }

  await logAudit({
    structureId: user.structureId,
    userId: user.id,
    action: enabled ? "cashier_tarifs_access_enabled" : "cashier_tarifs_access_disabled",
    details: { field, enabled },
  });

  revalidatePath("/reglages");
  revalidatePath("/soins");
  revalidatePath("/tarifs");
  revalidatePath("/tableau");
  revalidatePath("/", "layout");
}
