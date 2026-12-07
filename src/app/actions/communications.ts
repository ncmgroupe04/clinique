"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole, type Role } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/audit";

const ROLES = ["all", "structure_admin", "cashier", "docteur", "platform_admin"] as const;

function safe(formData: FormData, key: string): string { return String(formData.get(key) ?? "").trim(); }

export async function createPlatformAnnouncement(formData: FormData): Promise<{ message?: string; success?: boolean }> {
  const user = await requireRole("platform_admin");
  const title = safe(formData, "title").slice(0, 200);
  const body = safe(formData, "body").slice(0, 5000) || null;
  const audience = safe(formData, "audience") || "all";
  if (!title) return { message: "Titre requis." };
  if (!ROLES.includes(audience as (typeof ROLES)[number])) return { message: "Audience invalide." };
  const structureId = safe(formData, "structure_id") || null;
  const startsAt = safe(formData, "starts_at") ? new Date(safe(formData, "starts_at")).toISOString() : new Date().toISOString();
  const endsAt = safe(formData, "ends_at") ? new Date(safe(formData, "ends_at")).toISOString() : null;

  const supabase = createServiceClient();
  const { data: created, error } = await supabase.from("platform_announcements").insert({
    title, body, audience, structure_id: structureId, starts_at: startsAt, ends_at: endsAt, created_by: user.id,
  }).select("id").single();
  if (error || !created) return { message: "Création impossible." };

  const sendNotification = safe(formData, "send_notification") === "true";
  if (sendNotification) {
    let query = supabase.from("profiles").select("id, structure_id, role").eq("active", true);
    if (audience !== "all") query = query.eq("role", audience as Role);
    if (structureId) query = query.eq("structure_id", structureId);
    const { data: recipients } = await query;
    const rows = (recipients ?? []).map((r) => ({ user_id: r.id, title, body: body ?? "", type: "info" }));
    if (rows.length) await supabase.from("notifications").insert(rows);
  }

  await logAudit({ userId: user.id, action: "platform_announcement_created", details: { announcement_id: created.id, audience, send_notification: sendNotification } });
  revalidatePath("/admin/communications");
  return { success: true };
}

export async function setPlatformAnnouncementActive(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin");
  const id = safe(formData, "id");
  if (!z.string().uuid().safeParse(id).success) return;
  const active = safe(formData, "active") === "true";
  const supabase = createServiceClient();
  const { data: updated, error } = await supabase
    .from("platform_announcements")
    .update({ active, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error || !updated) return;
  await logAudit({ userId: user.id, action: active ? "platform_announcement_reactivated" : "platform_announcement_deactivated", details: { announcement_id: id } });
  revalidatePath("/admin/communications");
}

export async function togglePlatformFeatureFlag(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin");
  const key = safe(formData, "key");
  if (!/^[a-z0-9_]+$/.test(key)) return;
  const enabled = safe(formData, "enabled") === "true";
  const supabase = createServiceClient();
  const { data: updated, error } = await supabase
    .from("platform_feature_flags")
    .update({ enabled, updated_at: new Date().toISOString() })
    .eq("key", key)
    .select("key")
    .maybeSingle();
  if (error || !updated) return;
  await logAudit({ userId: user.id, action: "feature_flag_updated", details: { key, enabled } });
  revalidatePath("/admin/communications");
}
