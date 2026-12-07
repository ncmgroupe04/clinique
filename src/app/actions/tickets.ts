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
    other_price: formData.get("other_price") ?? "",
    // Pour un service existant, le prix vient de la base ; pour « Autre
    // service », le prix saisi sert à créer/mettre à jour le tarif, puis la RPC
    // relit toujours le prix en base pour calculer le total.
    advance: formData.get("advance") ?? 0,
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

  // Les services ad hoc (« Autre service ») deviennent de vrais tarifs tickets :
  // le nom et le prix saisis sont enregistrés. Si un tarif du même nom existe
  // déjà (casse ignorée), il est réutilisé et son prix est mis à jour au lieu
  // de créer un doublon.
  let serviceId = d.service_id && d.service_id !== "" ? d.service_id : null;
  let serviceAudit:
    | { action: "service_created" | "service_updated"; name: string; price: number }
    | null = null;
  if (!serviceId) {
    const label = (d.other_label ?? "").trim();
    const price = d.other_price;
    if (!label || price === undefined || !Number.isInteger(price) || price < 0) {
      return { message: "Renseignez le nom et le prix du service." };
    }

    const admin = createServiceClient();

    // Créer ou modifier un tarif ticket reste soumis à l'autorisation tarifs
    // du caissier : « Autre service » ne doit pas contourner ce réglage.
    if (user.role === "cashier") {
      const { data: settings } = await admin
        .from("structures")
        .select("cashier_can_manage_tarifs_tickets")
        .eq("id", user.structureId)
        .maybeSingle();
      if (settings?.cashier_can_manage_tarifs_tickets !== true) {
        return {
          message:
            "Création de tarif non autorisée. Choisissez un service existant ou demandez à l'administrateur d'activer la gestion des tarifs tickets.",
        };
      }
    }
    const { data: existing } = await admin
      .from("services")
      .select("id, name")
      .eq("structure_id", user.structureId)
      .is("deleted_at", null);
    const match = (existing ?? []).find(
      (s) => String(s.name).trim().toLowerCase() === label.toLowerCase(),
    );

    if (match) {
      const { data: updated, error: updateErr } = await admin
        .from("services")
        .update({ name: label, price, active: true })
        .eq("id", match.id)
        .eq("structure_id", user.structureId)
        .select("id")
        .single();
      if (updateErr || !updated) return { message: "Création du service impossible." };
      serviceId = updated.id;
      serviceAudit = { action: "service_updated", name: label, price };
    } else {
      const { data: svc, error: svcErr } = await admin
        .from("services")
        .insert({
          structure_id: user.structureId,
          name: label,
          price,
          active: true,
        })
        .select("id")
        .single();
      if (svcErr || !svc) {
        // Création concurrente du même nom : on réutilise la ligne existante.
        const { data: raced } = await admin
          .from("services")
          .select("id, name")
          .eq("structure_id", user.structureId)
          .is("deleted_at", null);
        const again = (raced ?? []).find(
          (s) => String(s.name).trim().toLowerCase() === label.toLowerCase(),
        );
        if (!again) return { message: "Création du service impossible." };
        const { data: updated, error: updateErr } = await admin
          .from("services")
          .update({ name: label, price, active: true })
          .eq("id", again.id)
          .eq("structure_id", user.structureId)
          .select("id")
          .single();
        if (updateErr || !updated) return { message: "Création du service impossible." };
        serviceId = updated.id;
        serviceAudit = { action: "service_updated", name: label, price };
      } else {
        serviceId = svc.id;
        serviceAudit = { action: "service_created", name: label, price };
      }
    }
  }

  if (serviceAudit) {
    await logAudit({
      structureId: user.structureId,
      userId: user.id,
      action: serviceAudit.action,
      details: { name: serviceAudit.name, price: serviceAudit.price, source: "ticket" },
    });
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
  const calculatedTotal = (ticket as { total: number }).total;

  // Ajustement administratif borné (+/- 20 % du total calculé), motivé et tracé.
  const adjustmentRaw = formData.get("total_adjustment");
  if (user.role === "structure_admin" && adjustmentRaw && String(adjustmentRaw).trim() !== "") {
    const adjustment = Number(adjustmentRaw);
    const reason = String(formData.get("adjustment_reason") ?? "").trim();
    const maxDelta = Math.floor(calculatedTotal * 0.2);
    if (!Number.isInteger(adjustment) || Math.abs(adjustment) > maxDelta || reason.length < 5) {
      return { message: "Ajustement refusé : limite de 20 % et motif (5 caractères) requis." };
    }
    const { error: adjError } = await supabase.rpc("set_ticket_total", {
      p_ticket_id: ticketId,
      p_total: calculatedTotal + adjustment,
    });
    if (adjError) {
      console.error("set_ticket_total", adjError.message);
      return { message: "Ajustement du total impossible." };
    }
    await logAudit({
      structureId: user.structureId,
      userId: user.id,
      action: "ticket_total_adjusted",
      ticketId,
      details: { previous_total: calculatedTotal, adjustment, reason },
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
    if (error.message?.includes("réservée à")) {
      return { message: "Vous ne pouvez annuler que les tickets que vous avez créés." };
    }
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

  const { error } = await supabase
    .from("tickets")
    .update({ status: "actif" })
    .eq("id", ticketId)
    .eq("structure_id", user.structureId);
  if (error) return;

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