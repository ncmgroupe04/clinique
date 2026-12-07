"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/audit";

async function notifyStructure(structureId: string, title: string, body: string) {
  const supabase = createServiceClient();
  const { data: recipients } = await supabase.from("profiles").select("id").eq("structure_id", structureId).eq("role", "structure_admin").eq("active", true);
  for (const r of recipients ?? []) await supabase.from("notifications").insert({ user_id: r.id, title, body, type: "warning" });
}

export async function sendPlatformInvoiceReminder(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin");
  const id = String(formData.get("id") ?? "").trim();
  if (!z.string().uuid().safeParse(id).success) return;
  const supabase = createServiceClient();
  const { data: invoice } = await supabase.from("platform_invoices").select("id, structure_id, period, amount, status, invoice_number").eq("id", id).maybeSingle();
  if (!invoice || invoice.status === "payee") return;

  const title = `Relance facture ${invoice.invoice_number ?? invoice.period}`;
  const body = `Un paiement reste dû pour la période ${invoice.period}. Consultez votre espace Abonnement.`;
  await notifyStructure(invoice.structure_id as string, title, body);
  await supabase.from("platform_billing_reminders").upsert({ invoice_id: id, structure_id: invoice.structure_id, kind: "invoice_due", channel: "in_app" }, { onConflict: "invoice_id,kind,channel" });
  await logAudit({ structureId: invoice.structure_id as string, userId: user.id, action: "platform_invoice_reminder_sent", details: { invoice_id: id, channel: "in_app" } });
  revalidatePath("/admin/facturation");
}

export async function runPlatformBillingAutomationForm(): Promise<void> {
  await runPlatformBillingAutomation();
}

export async function runPlatformBillingAutomation(): Promise<{ reminders: number; invoicesCreated: number }> {
  const user = await requireRole("platform_admin");
  const supabase = createServiceClient();
  const now = new Date();
  let reminders = 0;

  const { data: invoices } = await supabase.from("platform_invoices").select("id, structure_id, period, invoice_number, due_at, created_at, status").eq("status", "en_attente").limit(500);
  for (const inv of invoices ?? []) {
    const referenceDate = inv.due_at ? new Date(inv.due_at as string) : new Date(inv.created_at as string);
    const days = Math.ceil((referenceDate.getTime() - now.getTime()) / 86_400_000);
    const kind = days <= -1 ? "invoice_due" : days <= 1 ? "j-1" : days <= 3 ? "j-3" : days <= 7 ? "j-7" : null;
    if (!kind) continue;
    const { data: existing } = await supabase.from("platform_billing_reminders").select("id").eq("invoice_id", inv.id).eq("kind", kind).eq("channel", "in_app").maybeSingle();
    if (existing) continue;
    await notifyStructure(inv.structure_id as string, `Facture ${inv.invoice_number ?? inv.period}`, kind === "invoice_due" ? "Paiement dû." : `Échéance dans ${Math.max(0, days)} jour(s).`);
    await supabase.from("platform_billing_reminders").insert({ invoice_id: inv.id, structure_id: inv.structure_id, kind, channel: "in_app" });
    reminders++;
  }

  const { data: expiring } = await supabase.from("structures").select("id, name, subscription_ends_at").eq("active", true).eq("suspended", false).not("subscription_ends_at", "is", null).limit(500);
  for (const s of expiring ?? []) {
    const ends = new Date(s.subscription_ends_at as string);
    const days = Math.ceil((ends.getTime() - now.getTime()) / 86_400_000);
    const kind = days < 0 ? "expire" : days <= 1 ? "j-1" : days <= 3 ? "j-3" : days <= 7 ? "j-7" : null;
    if (!kind) continue;
    const title = kind === "expire" ? `Abonnement ${s.name} expiré` : `Abonnement ${s.name}`;
    const body = kind === "expire" ? "L'abonnement est expiré." : `L'abonnement expire dans ${Math.max(0, days)} jour(s).`;
    await notifyStructure(s.id as string, title, body);
    reminders++;
  }

  await logAudit({ userId: user.id, action: "platform_billing_automation_run", details: { reminders } });
  revalidatePath("/admin/facturation");
  return { reminders, invoicesCreated: 0 };
}
