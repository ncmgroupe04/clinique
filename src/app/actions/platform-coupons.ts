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
  const supabase = createServiceClient();
  await supabase.from("platform_coupons").insert({
    code, discount_type: discountType, discount_value: discountValue,
    max_uses: maxUsesRaw ? Number(maxUsesRaw) : null,
    expires_at: expiresRaw ? new Date(expiresRaw).toISOString() : null,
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
  const { data: invoice } = await supabase.from("platform_invoices").select("id, amount, status, coupon_id, original_amount, discount_amount, vat_rate").eq("id", invoiceId).maybeSingle();
  if (!invoice || invoice.status === "payee" || invoice.coupon_id) return;
  const { data: coupon } = await supabase.from("platform_coupons").select("id, discount_type, discount_value, max_uses, used_count, expires_at, active").eq("code", code).maybeSingle();
  if (!coupon?.active) return;
  if (coupon.expires_at && new Date(coupon.expires_at as string).getTime() < Date.now()) return;
  if (coupon.max_uses !== null && (coupon.used_count as number) >= (coupon.max_uses as number)) return;

  const originalAmount = (invoice.original_amount as number | null) ?? (invoice.amount as number);
  const existingDiscount = (invoice.discount_amount as number | null) ?? 0;
  const vatRate = (invoice.vat_rate as number | null) ?? 0;
  const baseBeforeCoupon = Math.max(0, originalAmount - existingDiscount);
  const couponDiscount = coupon.discount_type === "percent"
    ? Math.round(baseBeforeCoupon * (Math.min(100, coupon.discount_value as number) / 100))
    : Math.min(baseBeforeCoupon, coupon.discount_value as number);
  const totalDiscount = existingDiscount + couponDiscount;
  const baseAfterCoupon = Math.max(0, originalAmount - totalDiscount);
  const vatAmount = Math.round(baseAfterCoupon * (vatRate / 100));
  const amount = baseAfterCoupon + vatAmount;

  const { error } = await supabase.from("platform_invoices").update({ amount, discount_amount: totalDiscount, vat_amount: vatAmount, coupon_id: coupon.id }).eq("id", invoiceId);
  if (error) return;
  await supabase.from("platform_coupons").update({ used_count: (coupon.used_count as number) + 1 }).eq("id", coupon.id);
  await logAudit({ userId: user.id, action: "platform_coupon_applied", details: { invoice_id: invoiceId, coupon_id: coupon.id, discount_amount: couponDiscount } });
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
  await supabase.from("platform_credit_notes").insert({ invoice_id: invoiceId, amount, reason, refund, created_by: user.id }).throwOnError();
  await logAudit({ userId: user.id, action: "platform_credit_note_created", details: { invoice_id: invoiceId, amount, refund } });
  revalidatePath("/admin/facturation");
}
