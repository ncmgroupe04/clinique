"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole, type Role } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/audit";

const ROLES = ["platform_admin", "structure_admin", "cashier", "docteur"] as const satisfies readonly Role[];
const idSchema = z.string().uuid();

function safe(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

async function requirePlatformAdmin() {
  return requireRole("platform_admin");
}

async function countActivePlatformAdmins(excludeId?: string): Promise<number> {
  const supabase = createServiceClient();
  let query = supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("role", "platform_admin")
    .eq("active", true);
  if (excludeId) query = query.neq("id", excludeId);
  const { count } = await query;
  return count ?? 0;
}

async function assertCanChangeRole(userId: string, nextRole: Role | null, currentRole: Role, currentUserId: string) {
  if (userId === currentUserId && nextRole && nextRole !== currentRole) {
    throw new Error("Impossible de modifier votre propre rôle.");
  }
  if (currentRole === "platform_admin" && nextRole !== "platform_admin") {
    const remaining = await countActivePlatformAdmins(userId);
    if (remaining < 1) throw new Error("Impossible de retirer le dernier Super Admin actif.");
  }
}

async function verifyStructure(structureId: string | null, role: Role) {
  if (role === "platform_admin") return null;
  if (!structureId) throw new Error("Une structure est obligatoire pour ce rôle.");
  if (!idSchema.safeParse(structureId).success) throw new Error("Structure invalide.");
  const supabase = createServiceClient();
  const { data } = await supabase.from("structures").select("id").eq("id", structureId).maybeSingle();
  if (!data) throw new Error("Structure introuvable.");
  return structureId;
}

async function removeCreatedAuthUser(
  supabase: ReturnType<typeof createServiceClient>,
  userId: string,
): Promise<boolean> {
  // Supabase Admin renvoie `{ error }`, il ne rejette pas forcément.
  // Vérifier la réponse + faire un second contrôle, sans toucher un compte
  // existant : `userId` vient uniquement de `createUser` de cette tentative.
  try {
    const profileRemoved = await supabase.from("profiles").delete().eq("id", userId);
    if (profileRemoved.error) {
      console.error("[admin-users] rollback profil impossible", { code: profileRemoved.error.code ?? "unknown" });
    }
    const removed = await supabase.auth.admin.deleteUser(userId);
    if (removed.error) {
      console.error("[admin-users] rollback compte impossible", { code: removed.error.code ?? removed.error.status ?? "unknown" });
      return false;
    }
    return true;
  } catch {
    console.error("[admin-users] rollback compte impossible", { code: "exception" });
    return false;
  }
}

export async function createPlatformUser(formData: FormData): Promise<{ message?: string; success?: boolean }> {
  const actor = await requirePlatformAdmin();

  const email = safe(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");
  const fullName = safe(formData, "full_name") || null;
  const role = safe(formData, "role") as Role;
  const structureId = safe(formData, "structure_id") || null;

  if (!z.string().email().safeParse(email).success) return { message: "E-mail invalide." };
  if (!ROLES.includes(role)) return { message: "Rôle invalide." };
  // Supabase Auth applique aussi sa politique serveur ; on exige déjà 12 caractères.
  if (password.length < 12) return { message: "Mot de passe : 12 caractères minimum." };

  let checkedStructure: string | null;
  try {
    checkedStructure = await verifyStructure(structureId, role);
  } catch (e) {
    return { message: e instanceof Error ? e.message : "Structure invalide." };
  }

  const supabase = createServiceClient();
  const { data: created, error: authError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (authError || !created.user) return { message: "Création du compte impossible." };

  const { error: profileError } = await supabase.from("profiles").insert({
    id: created.user.id,
    structure_id: checkedStructure,
    role,
    full_name: fullName,
    active: true,
  });
  if (profileError) {
    const rollbackComplete = await removeCreatedAuthUser(supabase, created.user.id);
    return {
      message: rollbackComplete
        ? "Création du profil impossible. Le compte temporaire a été annulé ; réessayez."
        : "Création du profil impossible. Compte temporaire en attente de réconciliation ; contactez le support.",
    };
  }

  await logAudit({ userId: actor.id, action: "admin_user_created", details: { target_user_id: created.user.id, role, structure_id: checkedStructure } });
  revalidatePath("/admin/users");
  return { success: true };
}

export async function setPlatformUserActive(formData: FormData): Promise<void> {
  const actor = await requirePlatformAdmin();
  const id = safe(formData, "id");
  if (!idSchema.safeParse(id).success || id === actor.id) return;
  const active = safe(formData, "active") === "true";

  const supabase = createServiceClient();
  const { data: target } = await supabase.from("profiles").select("role").eq("id", id).maybeSingle();
  if (!target) return;
  if (!active && target.role === "platform_admin") {
    const remaining = await countActivePlatformAdmins(id);
    if (remaining < 1) return;
  }

  const { error } = await supabase.from("profiles").update({ active }).eq("id", id);
  if (error) return;
  await logAudit({ userId: actor.id, action: active ? "admin_user_reactivated" : "admin_user_deactivated", details: { target_user_id: id } });
  revalidatePath("/admin/users");
}

export async function setPlatformUserRole(formData: FormData): Promise<void> {
  const actor = await requirePlatformAdmin();
  const id = safe(formData, "id");
  const role = safe(formData, "role") as Role;
  if (!idSchema.safeParse(id).success || !ROLES.includes(role)) return;

  const supabase = createServiceClient();
  const { data: target } = await supabase.from("profiles").select("role, structure_id").eq("id", id).maybeSingle();
  if (!target) return;
  const currentRole = target.role as Role;
  try {
    await assertCanChangeRole(id, role, currentRole, actor.id);
  } catch {
    return;
  }
  let structureId = target.structure_id as string | null;
  if (role === "platform_admin") structureId = null;
  else if (!structureId) return;
  try {
    structureId = await verifyStructure(structureId, role);
  } catch {
    return;
  }

  const { error } = await supabase.from("profiles").update({ role, structure_id: structureId }).eq("id", id);
  if (error) return;
  await logAudit({ userId: actor.id, action: "admin_user_role_changed", details: { target_user_id: id, role, structure_id: structureId } });
  revalidatePath("/admin/users");
}

export async function setPlatformUserStructure(formData: FormData): Promise<void> {
  const actor = await requirePlatformAdmin();
  const id = safe(formData, "id");
  if (!idSchema.safeParse(id).success) return;
  const structureInput = safe(formData, "structure_id") || null;

  const supabase = createServiceClient();
  const { data: target } = await supabase.from("profiles").select("role").eq("id", id).maybeSingle();
  if (!target) return;
  const role = target.role as Role;
  let structureId: string | null;
  try {
    structureId = await verifyStructure(structureInput, role);
  } catch {
    return;
  }

  const { error } = await supabase.from("profiles").update({ structure_id: structureId }).eq("id", id);
  if (error) return;
  await logAudit({ userId: actor.id, action: "admin_user_structure_changed", details: { target_user_id: id, structure_id: structureId } });
  revalidatePath("/admin/users");
}

export async function resetPlatformUserPassword(formData: FormData): Promise<{ message?: string; success?: boolean }> {
  const actor = await requirePlatformAdmin();
  const id = safe(formData, "id");
  if (!idSchema.safeParse(id).success) return { message: "Utilisateur invalide." };

  const supabase = createServiceClient();
  const { data: targetUser, error } = await supabase.auth.admin.getUserById(id);
  if (error || !targetUser.user?.email) return { message: "Utilisateur introuvable." };
  const { error: resetError } = await supabase.auth.resetPasswordForEmail(targetUser.user.email);
  if (resetError) return { message: "Envoi du lien impossible." };
  await logAudit({ userId: actor.id, action: "admin_user_password_reset_requested", details: { target_user_id: id } });
  revalidatePath("/admin/users");
  return { success: true, message: "Lien de réinitialisation envoyé (si SMTP configuré)." };
}

export async function revokePlatformUserSessions(formData: FormData): Promise<void> {
  const actor = await requirePlatformAdmin();
  const id = safe(formData, "id");
  if (!idSchema.safeParse(id).success) return;
  const supabase = createServiceClient();
  // Supabase Admin `signOut(jwt)` révoque un JWT fourni, pas un user_id.
  // On retire les sessions Auth du user côté serveur, service_role uniquement.
  const { error } = await supabase.schema("auth").from("sessions").delete().eq("user_id", id);
  if (error) return;
  await supabase.schema("auth").from("refresh_tokens").delete().eq("user_id", id).throwOnError();
  await logAudit({ userId: actor.id, action: "admin_user_sessions_revoked", details: { target_user_id: id } });
  revalidatePath("/admin/users");
}

export async function deletePlatformUser(formData: FormData): Promise<{ message?: string; success?: boolean }> {
  const actor = await requirePlatformAdmin();
  const id = safe(formData, "id");
  if (!idSchema.safeParse(id).success) return { message: "Utilisateur invalide." };
  if (id === actor.id) return { message: "Impossible de supprimer son propre compte." };

  const supabase = createServiceClient();
  const { data: target } = await supabase.from("profiles").select("role").eq("id", id).maybeSingle();
  if (!target) return { message: "Utilisateur introuvable." };
  if (target.role === "platform_admin") {
    const remaining = await countActivePlatformAdmins(id);
    if (remaining < 1) return { message: "Impossible de supprimer le dernier Super Admin." };
  }

  const { error } = await supabase.auth.admin.deleteUser(id);
  if (error) return { message: "Suppression impossible si le compte a des documents ou contraintes." };
  await logAudit({ userId: actor.id, action: "admin_user_deleted", details: { target_user_id: id } });
  revalidatePath("/admin/users");
  return { success: true };
}
