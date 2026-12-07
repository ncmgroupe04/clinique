"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/audit";

export async function createPlatformCoupon(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin");
  const code = String(formData.get("code") ?? "").trim().toUpperCase().slice(0, 40);
  const discountType = formData.get("discount_type") === "amount" ? "amount" : "percent";
  const discountValue = Number(formData.get("discount_value"));
  const maxUsesRaw = String(formData.get("max_uses") ?? "").trim();
  const expiresRaw = String(formData.get("expires_at") ?? "").trim();
  if (!/^[A-Z0-9_-]{3,40}$/.test(code) || !Number.isInteger(discountValue) || discountValue < 0 || (discountType === "percent" && discountValue > 100)) return;
  let maxUses: number | null = null;
  if (maxUsesRaw) {
    if (!/^\d+$/.test(maxUsesRaw)) return;
    const parsedMaxUses = Number(maxUsesRaw);
    if (!Number.isSafeInteger(parsedMaxUses) || parsedMaxUses <= 0) return;
    maxUses = parsedMaxUses;
  }
  let expiresAt: string | null = null;
  if (expiresRaw) {
    const expiresDate = new Date(expiresRaw);
    if (!Number.isFinite(expiresDate.getTime())) return;
    expiresAt = expiresDate.toISOString();
  }
  const supabase = createServiceClient();
  await supabase.from("platform_coupons").insert({
    code, discount_type: discountType, discount_value: discountValue,
    max_uses: maxUses,
    expires_at: expiresAt,
    description: String(formData.get("description") ?? "").slice(0, 300) || null,
  }).throwOnError();
  await logAudit({ userId: user.id, action: "platform_coupon_created", details: { code, discount_type: discountType, discount_value: discountValue } });
  revalidatePath("/admin/facturation");
}

export async function applyPlatformCoupon(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin");
  const invoiceId = String(formData.get("id") ?? "").trim();
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  if (!z.string().uuid().safeParse(invoiceId).success || !/^[A-Z0-9_-]{3,40}$/.test(code)) return;

  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("apply_platform_coupon", {
    p_invoice_id: invoiceId,
    p_code: code,
    p_actor_id: user.id,
  });
  if (error) return;
  const result = (data ?? {}) as { ok?: boolean; coupon_id?: string; discount_amount?: number };
  if (result.ok !== true || !result.coupon_id) return;
  await logAudit({ userId: user.id, action: "platform_coupon_applied", details: { invoice_id: invoiceId, coupon_id: result.coupon_id, discount_amount: result.discount_amount ?? 0 } });
  revalidatePath("/admin/facturation");
}

export async function createPlatformCreditNote(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin");
  const invoiceId = String(formData.get("id") ?? "").trim();
  const amount = Number(formData.get("amount"));
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 500);
  const refund = formData.get("refund") === "true";
  if (!z.string().uuid().safeParse(invoiceId).success || !Number.isInteger(amount) || amount <= 0 || reason.length < 3) return;
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("create_platform_credit_note", {
    p_invoice_id: invoiceId,
    p_amount: amount,
    p_reason: reason,
    p_refund: refund,
    p_created_by: user.id,
  });
  if (error) return;
  const result = (data ?? {}) as { ok?: boolean };
  if (result.ok !== true) return;
  await logAudit({ userId: user.id, action: "platform_credit_note_created", details: { invoice_id: invoiceId, amount, refund } });
  revalidatePath("/admin/facturation");
}
