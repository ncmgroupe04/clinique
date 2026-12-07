"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/audit";

export async function bulkAssignPlan(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin");
  const planId = String(formData.get("plan_id") ?? "").trim() || null;
  const structureIds = formData.getAll("structure_id").map(String).filter((id) => z.string().uuid().safeParse(id).success);
  if (planId && !z.string().uuid().safeParse(planId).success) return;

  const supabase = createServiceClient();
  if (planId) {
    const { data } = await supabase.from("subscription_plans").select("id").eq("id", planId).maybeSingle();
    if (!data) return;
  }
  const { error } = await supabase.from("structures").update({ plan_id: planId }).in("id", structureIds);
  if (error || !structureIds.length) return;
  await logAudit({ userId: user.id, action: "plan_bulk_assigned", details: { plan_id: planId, count: structureIds.length } });
  revalidatePath("/admin");
  revalidatePath("/admin/structures");
  revalidateTag("plans", "max");
}

export async function createPlatformAddon(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin");
  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  const monthlyPrice = Number(formData.get("monthly_price"));
  const description = String(formData.get("description") ?? "").trim().slice(0, 500) || null;
  if (!name || !Number.isInteger(monthlyPrice) || monthlyPrice < 0) return;
  const supabase = createServiceClient();
  await supabase.from("platform_addons").insert({ name, monthly_price: monthlyPrice, description }).throwOnError();
  await logAudit({ userId: user.id, action: "platform_addon_created", details: { name, monthly_price: monthlyPrice } });
  revalidatePath("/admin/formules");
}

export async function attachStructureAddon(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin");
  const structureId = String(formData.get("structure_id") ?? "").trim();
  const addonId = String(formData.get("addon_id") ?? "").trim();
  if (!z.string().uuid().safeParse(structureId).success || !z.string().uuid().safeParse(addonId).success) return;
  const supabase = createServiceClient();
  await supabase.from("structure_addons").upsert({ structure_id: structureId, addon_id: addonId }).throwOnError();
  await logAudit({ structureId, userId: user.id, action: "structure_addon_attached", details: { addon_id: addonId } });
  revalidatePath("/admin");
}
