"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { createTicketSchema, type CreateTicketState } from "@/lib/validations/tickets";
import { assertDocumentQuota } from "@/lib/quotas";
import { assertPlanFeature } from "@/lib/plans";
import { logAudit } from "@/lib/audit";

export type { CreateTicketState };

export async function createTicket(
  _prev: CreateTicketState,
  formData: FormData,
): Promise<CreateTicketState> {
  const user = await requireRole("structure_admin", "cashier");
  if (!user.structureId) return { message: "Aucune structure associée." };
  try {
    await assertPlanFeature(user.structureId, "tickets");
  } catch (e) {
    return { message: e instanceof Error ? e.message : "Fonctionnalité non disponible." };
  }

  const parsed = createTicketSchema.safeParse({
    patient_name: formData.get("patient_name"),
    service_id: formData.get("service_id") ?? "",
    other_label: formData.get("other_label") ?? "",
    other_price: formData.get("other_price") ?? undefined,
    advance: formData.get("advance") ?? 0,
    total_override: formData.get("total_override") ?? undefined,
    quantity: formData.get("quantity") ?? 1,
  });
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }
  const d = parsed.data;

  try {
    await assertDocumentQuota(user.structureId);
  } catch (e) {
    return { message: e instanceof Error ? e.message : "Quota atteint." };
  }

  // Resolve service_id (create an ad-hoc service for "Autre service").
  let serviceId = d.service_id && d.service_id !== "" ? d.service_id : null;
  if (!serviceId) {
    if (!d.other_label || d.other_price === undefined) {
      return { message: "Service requis." };
    }
    const admin = createServiceClient();
    const { data: svc, error: svcErr } = await admin
      .from("services")
      .insert({
        structure_id: user.structureId,
        name: d.other_label,
        price: d.other_price,
        active: true,
      })
      .select("id")
      .single();
    if (svcErr || !svc) return { message: "Création du service impossible." };
    serviceId = svc.id;
  }

  const supabase = await createClient();
  const { data: ticket, error } = await supabase.rpc("create_ticket", {
    p_service_id: serviceId,
    p_patient_name: d.patient_name,
    p_quantity: d.quantity,
    p_advance: d.advance,
  });
  if (error || !ticket) {
    if (error) console.error("create_ticket", error.message);
    return { message: "Création du ticket impossible." };
  }

  const ticketId = (ticket as { id: string }).id;

  // Admin may override the total after creation.
  if (
    user.role === "structure_admin" &&
    d.total_override !== undefined &&
    d.total_override !== (ticket as { total: number }).total
  ) {
    await supabase.rpc("set_ticket_total", {
      p_ticket_id: ticketId,
      p_total: d.total_override,
    });
  }

  revalidatePath("/tickets");
  revalidatePath("/tickets/historique");
  redirect(`/tickets/${ticketId}`);
}

export async function registerPrintAction(ticketId: string): Promise<void> {
  const user = await requireRole("structure_admin", "cashier");
  if (user.structureId) {
    try {
      await assertPlanFeature(user.structureId, "impression_thermique");
    } catch {
      return;
    }
  }
  const supabase = await createClient();
  await supabase.rpc("register_print", { p_ticket_id: ticketId });
  revalidatePath(`/tickets/${ticketId}`);
}

export async function cancelTicketAction(
  _prev: { message?: string; success?: boolean } | undefined,
  formData: FormData,
): Promise<{ message?: string; success?: boolean }> {
  await requireRole("structure_admin", "cashier");
  const ticketId = String(formData.get("ticket_id") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 3) {
    return { message: "Motif requis (au moins 3 caractères)." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_ticket", {
    p_ticket_id: ticketId,
    p_reason: reason,
  });
  if (error) {
    console.error("cancel_ticket", error.message);
    return { message: "Annulation impossible." };
  }
  revalidatePath("/tickets");
  revalidatePath("/tickets/historique");
  revalidatePath(`/tickets/${ticketId}`);
  return { success: true, message: "Ticket annulé." };
}

export async function restoreTicket(formData: FormData): Promise<void> {
  const user = await requireRole("structure_admin", "platform_admin");
  if (!user.structureId) return;

  const ticketId = String(formData.get("ticket_id") ?? "");
  if (!ticketId) return;

  const supabase = await createServiceClient();
  const { data: ticket } = await supabase
    .from("tickets")
    .select("id, status")
    .eq("id", ticketId)
    .eq("structure_id", user.structureId)
    .maybeSingle();
  if (!ticket || ticket.status !== "annule") return;

  await supabase
    .from("tickets")
    .update({ status: "actif" })
    .eq("id", ticketId)
    .eq("structure_id", user.structureId);

  await logAudit({
    structureId: user.structureId,
    userId: user.id,
    action: "ticket_restore",
    ticketId,
  });

  revalidatePath("/tickets");
  revalidatePath("/tickets/historique");
  revalidatePath(`/tickets/${ticketId}`);
}