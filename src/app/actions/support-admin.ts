"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/audit";

function safe(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

async function insertNotification(userId: string, title: string, body: string) {
  const supabase = createServiceClient();
  await supabase.from("notifications").insert({ user_id: userId, title, body, type: "info" }).throwOnError();
}

export async function updateSupportDetails(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin", "structure_admin");
  const id = safe(formData, "id");
  if (!z.string().uuid().safeParse(id).success) return;

  const supabase = createServiceClient();
  const { data: ticket } = await supabase.from("support_tickets").select("id, structure_id").eq("id", id).maybeSingle();
  if (!ticket) return;
  if (user.role !== "platform_admin" && user.structureId !== ticket.structure_id) return;

  const assignedTo = safe(formData, "assigned_to") || null;
  if (assignedTo && !z.string().uuid().safeParse(assignedTo).success) return;
  const priority = safe(formData, "priority") || "normal";
  if (!["faible", "normal", "urgent"].includes(priority)) return;
  const category = safe(formData, "category").slice(0, 60) || null;
  const tags = safe(formData, "tags").split(",").map((t) => t.trim().slice(0, 30)).filter(Boolean).slice(0, 20);
  const slaRaw = safe(formData, "sla_due_at");
  const slaDueAt = slaRaw ? new Date(slaRaw).toISOString() : null;

  const patch: Record<string, unknown> = {
    priority,
    category,
    tags,
    sla_due_at: slaDueAt,
    updated_at: new Date().toISOString(),
    escalated_at: priority === "urgent" ? new Date().toISOString() : null,
  };
  if (user.role === "platform_admin") patch.assigned_to = assignedTo;
  const { error } = await supabase.from("support_tickets").update(patch).eq("id", id);
  if (error) return;

  await logAudit({ structureId: ticket.structure_id as string, userId: user.id, action: "support_details_updated", details: { ticket_id: id, assigned_to: assignedTo, priority, category } });
  if (user.role === "platform_admin") await notifySupportAssignee(id, assignedTo, "Demande support assignée");
  revalidatePath("/admin/support");
}

export async function addSupportTemplate(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin");
  const title = safe(formData, "title").slice(0, 120);
  const body = safe(formData, "body").slice(0, 5000);
  if (!title || !body) return;
  const category = safe(formData, "category").slice(0, 60) || null;
  const supabase = createServiceClient();
  await supabase.from("support_templates").insert({ title, body, category }).throwOnError();
  await logAudit({ userId: user.id, action: "support_template_created", details: { title } });
  revalidatePath("/admin/support");
}

export async function mergeSupportTicket(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin");
  const id = safe(formData, "id");
  const mergedIntoId = safe(formData, "merged_into_id");
  if (!z.string().uuid().safeParse(id).success || !z.string().uuid().safeParse(mergedIntoId).success || id === mergedIntoId) return;

  const supabase = createServiceClient();
  const { data: source } = await supabase.from("support_tickets").select("id, structure_id, merged_into_id").eq("id", id).maybeSingle();
  const { data: target } = await supabase.from("support_tickets").select("id, structure_id, merged_into_id").eq("id", mergedIntoId).maybeSingle();
  if (!source || !target) return;
  if (source.structure_id !== target.structure_id) return;
  if (source.merged_into_id || target.merged_into_id) return;
  const { error } = await supabase.from("support_tickets").update({ merged_into_id: mergedIntoId, status: "ferme", updated_at: new Date().toISOString(), resolved_at: new Date().toISOString() }).eq("id", id);
  if (error) return;
  await supabase.from("support_messages").update({ ticket_id: mergedIntoId }).eq("ticket_id", id).throwOnError();
  await logAudit({ userId: user.id, action: "support_ticket_merged", details: { ticket_id: id, merged_into_id: mergedIntoId } });
  revalidatePath("/admin/support");
}

export async function submitSupportSatisfaction(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin", "structure_admin", "cashier", "docteur");
  const id = safe(formData, "id");
  const satisfaction = Number(formData.get("satisfaction"));
  if (!z.string().uuid().safeParse(id).success || !Number.isInteger(satisfaction) || satisfaction < 1 || satisfaction > 5) return;

  const supabase = createServiceClient();
  const { data: ticket } = await supabase.from("support_tickets").select("id, structure_id").eq("id", id).maybeSingle();
  if (!ticket) return;
  if (user.role !== "platform_admin" && user.structureId !== ticket.structure_id) return;
  const { error } = await supabase.from("support_tickets").update({ satisfaction, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return;
  revalidatePath("/admin/support");
}

export async function notifySupportAssignee(ticketId: string, assignedTo: string | null, title: string) {
  if (!assignedTo) return;
  await insertNotification(assignedTo, title, `Demande support : ${ticketId}`);
}
