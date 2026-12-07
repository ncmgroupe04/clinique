"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/audit";

async function requirePlatformAdmin() { return requireRole("platform_admin"); }

function idFrom(formData: FormData, key = "id"): string | null {
  const id = String(formData.get(key) ?? "").trim();
  return z.string().uuid().safeParse(id).success ? id : null;
}

export async function anonymizeStructure(formData: FormData): Promise<{ message?: string; success?: boolean }> {
  const user = await requirePlatformAdmin();
  const structureId = idFrom(formData);
  if (!structureId) return { message: "Structure invalide." };
  const confirm = String(formData.get("confirm") ?? "").trim();
  if (confirm !== "ANONYMISER") return { message: "Confirmation requise : saisissez ANONYMISER." };

  const supabase = createServiceClient();
  const { error } = await supabase.rpc("anonymize_structure_rgpd", { p_structure_id: structureId });
  if (error) return { message: "Anonymisation impossible (vérifier contraintes / permissions)." };
  await supabase.from("rgpd_requests").insert({ structure_id: structureId, requested_by: user.id, kind: "anonymize", status: "done", details: { scope: "patient + contact + notes" } });
  await logAudit({ structureId, userId: user.id, action: "rgpd_structure_anonymized", details: { structure_id: structureId } });
  revalidatePath("/admin/rgpd");
  return { success: true, message: "Structure anonymisée." };
}

export async function softDeleteStructure(formData: FormData): Promise<{ message?: string; success?: boolean }> {
  const user = await requirePlatformAdmin();
  const structureId = idFrom(formData);
  if (!structureId) return { message: "Structure invalide." };
  const confirm = String(formData.get("confirm") ?? "").trim();
  if (confirm !== "SUPPRIMER") return { message: "Confirmation requise : saisissez SUPPRIMER." };

  const supabase = createServiceClient();
  const { error } = await supabase.from("structures").update({ active: false, suspended: true, deleted_at: new Date().toISOString() }).eq("id", structureId);
  if (error) return { message: "Suppression douce impossible." };
  await supabase.from("rgpd_requests").insert({ structure_id: structureId, requested_by: user.id, kind: "delete", status: "done", details: { mode: "soft_delete" } });
  await logAudit({ structureId, userId: user.id, action: "rgpd_structure_soft_deleted", details: { structure_id: structureId } });
  revalidatePath("/admin/rgpd");
  return { success: true, message: "Structure désactivée / suppression douce." };
}

export async function rectifyStructureContact(formData: FormData): Promise<void> {
  const user = await requirePlatformAdmin();
  const structureId = idFrom(formData);
  if (!structureId) return;
  const contactEmail = String(formData.get("contact_email") ?? "").trim().toLowerCase() || null;
  const phone = String(formData.get("phone") ?? "").trim().slice(0, 40) || null;
  const address = String(formData.get("address") ?? "").trim().slice(0, 300) || null;
  if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) return;
  const supabase = createServiceClient();
  await supabase.from("structures").update({ contact_email: contactEmail, phone, address }).eq("id", structureId);
  await supabase.from("rgpd_requests").insert({ structure_id: structureId, requested_by: user.id, kind: "rectify", status: "done" });
  revalidatePath("/admin/rgpd");
}

export async function logRgpdAccess(formData: FormData): Promise<void> {
  const user = await requirePlatformAdmin();
  const structureId = idFrom(formData);
  if (!structureId) return;
  const supabase = createServiceClient();
  await supabase.from("rgpd_requests").insert({ structure_id: structureId, requested_by: user.id, kind: "access", status: "done" });
}
