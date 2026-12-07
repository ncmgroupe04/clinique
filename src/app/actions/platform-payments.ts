"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/audit";
import { createWaveCheckout, newWaveClientReference, siteUrl, waveApiConfigured } from "@/lib/wave";

export async function startPlatformInvoicePaymentForm(formData: FormData): Promise<void> {
  await startPlatformInvoicePayment(formData);
}

export async function startPlatformInvoicePayment(formData: FormData): Promise<{ message?: string } | void> {
  const user = await requireRole("platform_admin");
  const id = String(formData.get("id") ?? "").trim();
  if (!z.string().uuid().safeParse(id).success) return { message: "Facture invalide." };
  if (!waveApiConfigured()) return { message: "Paiement en ligne indisponible ; paiement manuel possible." };

  const supabase = createServiceClient();
  const { data: invoice } = await supabase.from("platform_invoices").select("id, amount, status, invoice_number, period").eq("id", id).maybeSingle();
  if (!invoice || invoice.status === "payee") return { message: "Facture introuvable ou déjà payée." };
  if ((invoice.amount as number) <= 0) return { message: "Montant nul." };

  const clientReference = `platform-${newWaveClientReference(id)}`.slice(0, 255);
  // Une seule caisse Wave pending par facture. L'index unique DB + cette
  // vérification empêchent deux checkouts simultanés / deux paiements.
  const { data: activeCheckout, error: activeCheckoutError } = await supabase
    .from("platform_payments")
    .select("id")
    .eq("invoice_id", id)
    .eq("status", "pending")
    .limit(1)
    .maybeSingle();
  if (activeCheckoutError) return { message: "Vérification paiement impossible." };
  if (activeCheckout) return { message: "Un paiement est déjà en cours pour cette facture." };
  const { error } = await supabase.from("platform_payments").insert({ invoice_id: id, client_reference: clientReference, amount: invoice.amount, provider: "wave" });
  if (error) return { message: error.code === "23505" ? "Un paiement est déjà en cours pour cette facture." : "Préparation paiement impossible." };

  let checkout: { id: string; wave_launch_url: string };
  try {
    const base = await siteUrl();
    checkout = await createWaveCheckout({
      amount: invoice.amount as number,
      clientReference,
      successUrl: `${base}/admin/facturation?payment=success`,
      errorUrl: `${base}/admin/facturation?payment=error`,
    });
    await supabase.from("platform_payments").update({ session_id: checkout.id }).eq("client_reference", clientReference);
    await logAudit({ userId: user.id, action: "platform_wave_checkout_created", details: { invoice_id: id, client_reference: clientReference, amount: invoice.amount } });
  } catch {
    await supabase.from("platform_payments").update({ status: "failed", completed_at: new Date().toISOString() }).eq("client_reference", clientReference);
    return { message: "Wave indisponible ; paiement manuel possible." };
  }
  revalidatePath("/admin/facturation");
  redirect(checkout.wave_launch_url);
}
