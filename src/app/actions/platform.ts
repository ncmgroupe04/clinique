"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/audit";
import { LOCK_CHOICES } from "@/lib/lock-options";

type State = { message?: string; success?: boolean; errors?: Record<string, string[]> } | undefined;

function currentPeriod(): string {
  return new Date().toISOString().slice(0, 7);
}

function validPeriod(period: string): boolean {
  if (!/^\d{4}-\d{2}$/.test(period)) return false;
  const [year, month] = period.split("-").map(Number);
  return year >= 1900 && year <= 9999 && month >= 1 && month <= 12;
}

export async function generatePlatformInvoices(formData: FormData): Promise<void> {
  await requireRole("platform_admin");
  const period = String(formData.get("period") || currentPeriod());
  if (!validPeriod(period)) return;
  const admin = createServiceClient();
  const { getVatRate } = await import("@/lib/platform-settings");
  const vatRate = await getVatRate();

  const [{ data: structures }, { data: plans }] = await Promise.all([
    admin.from("structures").select("id, plan_id, active, suspended, discount_percent, billing_name, billing_address, name").eq("active", true).eq("suspended", false).is("deleted_at", null),
    admin.from("subscription_plans").select("id, monthly_price").eq("active", true),
  ]);
  const prices = new Map((plans ?? []).map((p) => [p.id, p.monthly_price]));
  const [year, month] = period.split("-").map(Number);
  const dueAt = new Date(Date.UTC(year, month, 14)).toISOString(); // le 14 du mois suivant
  const monthKey = period.replace("-", "");

  for (const s of structures ?? []) {
    if (!s.plan_id) continue; // aucune formule = aucune facture implicite
    const planPrice = prices.get(s.plan_id);
    if (planPrice === undefined || planPrice === null || !Number.isInteger(planPrice) || planPrice < 0) continue;
    const originalAmount = planPrice;
    const discountPercent = Math.min(100, Math.max(0, Number(s.discount_percent ?? 0)));
    const discountAmount = Math.round(originalAmount * (discountPercent / 100));
    const base = Math.max(0, originalAmount - discountAmount);
    const vatAmount = Math.round(base * (vatRate / 100));
    const amount = base + vatAmount;
    const { error: invoiceError } = await admin
      .from("platform_invoices")
      .upsert(
        {
          structure_id: s.id,
          period,
          amount,
          original_amount: originalAmount,
          discount_amount: discountAmount,
          vat_rate: vatRate,
          vat_amount: vatAmount,
          status: "en_attente",
          invoice_number: `INV-${monthKey}-${String(s.id).slice(0, 8)}`,
          due_at: dueAt,
          billing_name: s.billing_name ?? s.name ?? null,
          billing_address: s.billing_address ?? null,
        },
        { onConflict: "structure_id,period", ignoreDuplicates: true },
      );
    if (invoiceError) {
      console.error("platform_invoice_upsert", { code: invoiceError.code ?? "unknown", structure_id: s.id });
      throw invoiceError;
    }
  }
  revalidatePath("/admin/facturation");
}

export async function markInvoicePaid(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin");
  const id = String(formData.get("id") ?? "").trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return;
  // Confirmation explicite serveur : impossible de marquer payée sur simple clic.
  if (formData.get("payment_verified") !== "true") return;
  const paymentMethod = String(formData.get("payment_method") ?? "wave").slice(0, 60);
  const provider = String(formData.get("provider") ?? paymentMethod).slice(0, 60);
  const providerReference = String(formData.get("provider_reference") ?? "").trim().slice(0, 120) || null;
  const admin = createServiceClient();
  const paidAt = new Date().toISOString();
  const { data: updated, error } = await admin
    .from("platform_invoices")
    .update({ status: "payee", paid_at: paidAt, payment_method: paymentMethod, provider, provider_reference: providerReference })
    .eq("id", id)
    .eq("status", "en_attente")
    .select("id")
    .maybeSingle();
  if (error || !updated) return;
  await logAudit({ userId: user.id, action: "platform_invoice_marked_paid", details: { invoice_id: id, payment_method: paymentMethod, provider, provider_reference: providerReference } });
  revalidatePath("/admin/facturation");
}

export async function createSupportTicket(_prev: State, formData: FormData): Promise<State> {
  const user = await requireRole("structure_admin");
  if (!user.structureId) return { message: "Aucune structure associée." };
  const subject = String(formData.get("subject") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();
  const priority = String(formData.get("priority") ?? "normal");
  if (subject.length < 3 || message.length < 3) {
    return { errors: { subject: ["Sujet et message requis (3 caractères minimum)."] } };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("support_tickets").insert({
    structure_id: user.structureId,
    subject: subject.slice(0, 200),
    message: message.slice(0, 5000),
    priority: ["faible", "normal", "urgent"].includes(priority) ? priority : "normal",
  });
  if (error) {
    console.error("support_ticket", error.message);
    return { message: "Envoi impossible." };
  }
  revalidatePath("/admin/support");
  return { success: true, message: "Demande envoyée." };
}

export async function replySupportTicket(_prev: State, formData: FormData): Promise<State> {
  const user = await requireRole("platform_admin", "structure_admin");
  const ticketId = String(formData.get("ticket_id") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  if (!ticketId || body.length < 2) return { message: "Réponse trop courte." };
  const kind = formData.get("kind") === "internal_note" ? "internal_note" : "reply";
  if (kind === "internal_note" && user.role !== "platform_admin") return { message: "Note interne réservée." };

  const attachmentsRaw = String(formData.get("attachments") ?? "").trim();
  const attachments: { name: string; url: string }[] = [];
  for (const part of attachmentsRaw.split(";").map((p) => p.trim()).filter(Boolean).slice(0, 10)) {
    const [name, url] = part.split("|").map((p) => p.trim());
    if (!name || !url) continue;
    if (!/^https:\/\/[A-Za-z0-9.-]+(?::\d+)?(?:\/[^\s]*)?$/i.test(url)) continue;
    attachments.push({ name: name.slice(0, 120), url });
  }

  const supabase = await createClient();
  const { data: ticket } = await supabase.from("support_tickets").select("id, structure_id, first_response_at").eq("id", ticketId).maybeSingle();
  if (!ticket) return { message: "Demande introuvable." };
  if (user.role !== "platform_admin" && user.structureId !== ticket.structure_id) return { message: "Accès refusé." };

  const { error } = await supabase
    .from("support_messages")
    .insert({ ticket_id: ticketId, body: body.slice(0, 5000), kind, attachments });
  if (error) {
    console.error("support_reply", error.message);
    return { message: "Réponse impossible." };
  }

  const now = new Date().toISOString();
  await supabase
    .from("support_tickets")
    .update({
      status: "en_cours",
      updated_at: now,
      ...(kind === "reply" && !ticket.first_response_at ? { first_response_at: now } : {}),
    })
    .eq("id", ticketId);

  if (kind === "reply") {
    const admin = createServiceClient();
    const { data: recipients } = await admin
      .from("profiles")
      .select("id")
      .eq("structure_id", ticket.structure_id)
      .eq("role", "structure_admin")
      .eq("active", true);
    for (const recipient of recipients ?? []) {
      await admin.from("notifications").insert({ user_id: recipient.id, title: "Réponse support", body: body.slice(0, 300), type: "info" });
    }
  }

  revalidatePath("/admin/support");
  revalidatePath("/support");
  return { success: true };
}

export async function updateSupportStatus(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin", "structure_admin");
  const id = String(formData.get("id") ?? "").trim();
  const status = String(formData.get("status") ?? "");
  if (!id || !["ouvert", "en_cours", "resolu", "ferme"].includes(status)) return;

  const supabase = await createClient();
  const { data: current } = await supabase.from("support_tickets").select("id, structure_id, status").eq("id", id).maybeSingle();
  if (!current) return;
  if (user.role !== "platform_admin" && user.structureId !== current.structure_id) return;

  const now = new Date().toISOString();
  const wasClosed = current.status === "resolu" || current.status === "ferme";
  const willClose = status === "resolu" || status === "ferme";
  const patch: Record<string, unknown> = { status, updated_at: now, resolved_at: willClose ? now : null };
  if (wasClosed && status === "ouvert") patch.reopened_at = now;
  const { error } = await supabase
    .from("support_tickets")
    .update(patch)
    .eq("id", id);
  if (error) return;
  await logAudit({ structureId: current.structure_id as string, userId: user.id, action: status === "ouvert" && wasClosed ? "support_ticket_reopened" : "support_status_updated", details: { ticket_id: id, status } });
  revalidatePath("/admin/support");
}

export async function markNotificationRead(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin", "structure_admin", "cashier", "docteur");
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("notifications").update({ read: true }).eq("id", id).eq("user_id", user.id);
  revalidatePath("/admin/notifications");
}

export async function markAllNotificationsRead(): Promise<void> {
  const user = await requireRole("platform_admin", "structure_admin", "cashier", "docteur");
  const supabase = await createClient();
  await supabase.from("notifications").update({ read: true }).eq("user_id", user.id).eq("read", false);
  revalidatePath("/admin/notifications");
}

export async function ensurePlatformNotifications(): Promise<void> {
  await requireRole("platform_admin");
  const admin = createServiceClient();
  const [{ data: admins }, { data: structures }, { data: existing }] = await Promise.all([
    admin.from("profiles").select("id").eq("role", "platform_admin").eq("active", true),
    admin.from("structures").select("id, name, subscription_ends_at, active, suspended, registration_fee_paid"),
    // Déduplication sur toute la durée de vie, pas seulement la journée :
    // le layout peut s'afficher plusieurs fois et générer des doublons.
    admin.from("notifications").select("user_id, title, body"),
  ]);

  const adminIds = (admins ?? []).map((a) => a.id as string);
  if (!adminIds.length) return;

  const now = new Date();
  const alerts: { title: string; body: string; type: string }[] = [];

  for (const s of structures ?? []) {
    if (!s.subscription_ends_at) continue;
    const days = Math.ceil((new Date(s.subscription_ends_at).getTime() - now.getTime()) / 86_400_000);
    if (days <= 7) {
      alerts.push({
        title: `Abonnement · ${s.name}`,
        body: days < 0
          ? "L'abonnement est expiré. Prévenez la structure."
          : `L'abonnement expire dans ${days} jour(s).`,
        type: "warning",
      });
    }
  }

  // Même règle que l'onglet « En attente » de la page Inscriptions : une
  // structure suspendue n'est pas une inscription à valider.
  const pending = (structures ?? []).filter((s) => !s.registration_fee_paid && !s.suspended).length;
  if (pending > 0) {
    alerts.push({
      title: `${pending} inscription(s) à valider`,
      body: "Consultez la page Inscriptions.",
      type: "info",
    });
  }

  const seen = new Set((existing ?? []).map((n) => `${n.user_id}|${n.title}|${n.body}`));
  const toInsert: { user_id: string; title: string; body: string; type: string }[] = [];
  for (const userId of adminIds) {
    for (const alert of alerts) {
      const key = `${userId}|${alert.title}|${alert.body}`;
      if (seen.has(key)) continue;
      seen.add(key);
      toInsert.push({ user_id: userId, ...alert });
    }
  }
  if (toInsert.length) {
    // L'index unique garantit l'idempotence même si deux rendus du layout
    // s'exécutent en parallèle.
    const { error } = await admin.from("notifications").upsert(toInsert, {
      onConflict: "user_id,title,body",
      ignoreDuplicates: true,
    });
    if (error) console.error("ensure_platform_notifications", error.message);
  }
}

/** Délai de verrouillage choisi par le caissier pour son propre poste. */
export async function setMyLockTimeout(minutes: number): Promise<void> {
  const user = await requireRole("cashier");
  if (!(LOCK_CHOICES as readonly number[]).includes(minutes)) return;
  const admin = createServiceClient();
  await admin.from("platform_settings").upsert({
    key: `lock_timeout_${user.id}`,
    value: String(minutes),
    updated_at: new Date().toISOString(),
  });
  await logAudit({ userId: user.id, action: "lock_timeout_updated", details: { minutes } });
  revalidatePath("/profil");
}

export async function updatePlatformSetting(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin");
  const key = String(formData.get("key") ?? "").trim();
  let value = String(formData.get("value") ?? "").trim();
  if (!key) return;

  const allowedKeys = new Set([
    "platform_name", "currency", "vat_rate", "support_email", "default_plan",
    "lock_timeout_minutes", "maintenance_mode", "read_only_mode",
  ]);
  if (!allowedKeys.has(key)) return;

  if (key === "lock_timeout_minutes") {
    const minutes = Number(value);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 60) {
      redirect("/admin/parametres?saved=invalid_timeout");
    }
    value = String(minutes);
  }
  if (key === "vat_rate") {
    const rate = Number(value.replace(",", "."));
    if (!Number.isInteger(rate) || rate < 0 || rate > 100) redirect("/admin/parametres?saved=invalid_vat");
    value = String(rate);
  }
  if (key === "maintenance_mode" || key === "read_only_mode") {
    value = value === "true" ? "true" : "false";
  }
  if (key === "platform_name") value = value.slice(0, 120);
  if (key === "currency") value = value.slice(0, 30);
  if (key === "support_email" && value) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) redirect("/admin/parametres?saved=invalid_support_email");
  }
  if (key === "default_plan" && value) {
    const admin = createServiceClient();
    const { data } = await admin.from("subscription_plans").select("id").eq("id", value).maybeSingle();
    if (!data) redirect("/admin/parametres?saved=invalid_default_plan");
  }

  const admin = createServiceClient();
  await admin.from("platform_settings").upsert({ key, value, updated_at: new Date().toISOString() });
  await logAudit({ userId: user.id, action: "platform_setting_updated", details: { key } });
  revalidatePath("/admin/parametres");
  revalidatePath("/admin/communications");
  redirect(`/admin/parametres?saved=${encodeURIComponent(key)}`);
}
