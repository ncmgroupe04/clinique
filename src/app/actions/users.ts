"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/audit";
import { assertPlanLimit } from "@/lib/plans";
import { describeAuthError, isEmailTaken } from "@/lib/auth-errors";
import { createUserSchema, updateUserSchema, resetPasswordSchema, type UserState } from "@/lib/validations/users";

export type { UserState };

type ServiceClient = ReturnType<typeof createServiceClient>;

/**
 * Retrouve un compte Auth par e-mail. L'API admin de Supabase n'expose pas de
 * recherche directe : on parcourt les pages (le volume reste faible).
 */
async function findAuthUserByEmail(admin: ServiceClient, email: string) {
  const target = email.trim().toLowerCase();
  const perPage = 200;
  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) return null;
    const found = data.users.find((u) => u.email?.toLowerCase() === target);
    if (found) return found;
    if (data.users.length < perPage) return null;
  }
  return null;
}

/**
 * L'adresse existe déjà dans Auth. Deux cas :
 * - un profil existe : le compte est réellement utilisé, on refuse ;
 * - aucun profil : compte orphelin (inscription interrompue), on le rattache à
 *   la structure avec le mot de passe choisi par l'administrateur.
 */
async function attachOrphanAccount(
  admin: ServiceClient,
  params: { email: string; password: string; full_name: string; role: string },
  structureId: string,
  actorId: string,
): Promise<UserState> {
  const taken = { message: "Cette adresse e-mail est déjà utilisée par un compte existant." };
  const existing = await findAuthUserByEmail(admin, params.email);
  if (!existing) return taken;

  const { data: profile } = await admin
    .from("profiles")
    .select("id")
    .eq("id", existing.id)
    .maybeSingle();
  if (profile) return taken;

  const { error: updateError } = await admin.auth.admin.updateUserById(existing.id, {
    password: params.password,
    email_confirm: true,
  });
  if (updateError) {
    console.error("attach_orphan_account", updateError.code, updateError.message);
    return { message: describeAuthError(updateError) ?? taken.message };
  }

  const { error: profileError } = await admin.from("profiles").insert({
    id: existing.id,
    structure_id: structureId,
    role: params.role,
    full_name: params.full_name,
    active: true,
  });
  if (profileError) {
    console.error("attach_orphan_profile", profileError.message);
    return { message: "Création du profil impossible." };
  }

  await logAudit({
    structureId,
    userId: actorId,
    action: "user_created",
    details: {
      target_id: existing.id,
      email: params.email,
      role: params.role,
      full_name: params.full_name,
      recovered_account: true,
    },
  });
  revalidatePath("/utilisateurs");
  return { success: true, message: "Compte créé." };
}

export async function createUser(
  _prev: UserState,
  formData: FormData,
): Promise<UserState> {
  const user = await requireRole("structure_admin", "platform_admin");
  if (!user.structureId && user.role !== "platform_admin") {
    return { message: "Aucune structure associée." };
  }
  const structureId = user.structureId;
  if (!structureId) return { message: "Aucune structure associée." };

  const parsed = createUserSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    full_name: formData.get("full_name"),
    role: formData.get("role"),
  });
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }
  const d = parsed.data;

  // Un admin de structure ne peut pas créer d'autres admins de structure :
  // cela contournerait les limites de formule et élèverait durablement ses droits.
  if (d.role === "structure_admin" && user.role === "structure_admin") {
    return { message: "La création d'administrateurs est réservée à la plateforme." };
  }

  if ((d.role === "cashier" || d.role === "docteur") && user.role === "structure_admin") {
    try {
      await assertPlanLimit(structureId, d.role as "cashier" | "docteur");
    } catch (e) {
      return { message: e instanceof Error ? e.message : "Limite atteinte." };
    }
  }

  const admin = createServiceClient();

  // Create auth user (auto-confirmed).
  const { data: authData, error: authError } = await admin.auth.admin.createUser({
    email: d.email,
    password: d.password,
    email_confirm: true,
  });
  if (authError || !authData.user) {
    if (authError) {
      console.error("create_user", authError.code, authError.status, authError.message);
      // Adresse déjà enregistrée : on tente de récupérer un compte orphelin
      // (inscription interrompue, sans profil) avant de refuser.
      if (isEmailTaken(authError)) {
        return attachOrphanAccount(admin, d, structureId, user.id);
      }
      return { message: describeAuthError(authError) ?? "Création du compte impossible." };
    }
    return { message: "Création du compte impossible." };
  }

  const newUserId = authData.user.id;

  // Create profile.
  const { error: profileError } = await admin.from("profiles").insert({
    id: newUserId,
    structure_id: structureId,
    role: d.role,
    full_name: d.full_name,
    active: true,
  });

  if (profileError) {
    // Best-effort cleanup.
    await admin.auth.admin.deleteUser(newUserId);
    return { message: "Création du profil impossible." };
  }

  await logAudit({
    structureId,
    userId: user.id,
    action: "user_created",
    details: { target_id: newUserId, email: d.email, role: d.role, full_name: d.full_name },
  });
  revalidatePath("/utilisateurs");
  return { success: true, message: "Compte créé." };
}

export async function updateUser(
  _prev: UserState,
  formData: FormData,
): Promise<UserState> {
  const user = await requireRole("structure_admin", "platform_admin");
  if (!user.structureId && user.role !== "platform_admin") {
    return { message: "Aucune structure associée." };
  }

  const parsed = updateUserSchema.safeParse({
    user_id: formData.get("user_id"),
    full_name: formData.get("full_name"),
    email: formData.get("email"),
  });
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }
  const d = parsed.data;

  // Ensure the target user belongs to the caller's structure (unless platform admin).
  const supabase = await createClient();
  if (user.role !== "platform_admin") {
    const { data: profile } = await supabase
      .from("profiles")
      .select("structure_id")
      .eq("id", d.user_id)
      .maybeSingle();
    if (!profile || profile.structure_id !== user.structureId) {
      return { message: "Utilisateur introuvable." };
    }
  }

  const admin = createServiceClient();

  // Update email in auth.
  const { error: authError } = await admin.auth.admin.updateUserById(d.user_id, {
    email: d.email,
  });
  if (authError) {
    console.error("update_user_email", authError.code, authError.status, authError.message);
    return { message: describeAuthError(authError) ?? "Mise à jour de l'e-mail impossible." };
  }

  // Update profile name.
  await admin.from("profiles").update({ full_name: d.full_name }).eq("id", d.user_id);
  await logAudit({
    structureId: user.structureId,
    userId: user.id,
    action: "user_updated",
    details: { target_id: d.user_id, email: d.email, full_name: d.full_name },
  });

  revalidatePath("/utilisateurs");
  return { success: true, message: "Compte mis à jour." };
}

export async function resetUserPassword(
  _prev: UserState,
  formData: FormData,
): Promise<UserState> {
  const user = await requireRole("structure_admin", "platform_admin");
  if (!user.structureId && user.role !== "platform_admin") {
    return { message: "Aucune structure associée." };
  }

  const parsed = resetPasswordSchema.safeParse({
    user_id: formData.get("user_id"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }
  const d = parsed.data;

  if (user.role !== "platform_admin") {
    const supabase = await createClient();
    const { data: profile } = await supabase
      .from("profiles")
      .select("structure_id")
      .eq("id", d.user_id)
      .maybeSingle();
    if (!profile || profile.structure_id !== user.structureId) {
      return { message: "Utilisateur introuvable." };
    }
  }

  const admin = createServiceClient();
  const { error } = await admin.auth.admin.updateUserById(d.user_id, {
    password: d.password,
  });
  if (error) {
    console.error("reset_user_password", error.code, error.status, error.message);
    return { message: describeAuthError(error) ?? "Réinitialisation impossible." };
  }

  await logAudit({
    structureId: user.structureId,
    userId: user.id,
    action: "user_password_reset",
    details: { target_id: d.user_id },
  });
  revalidatePath("/utilisateurs");
  return { success: true, message: "Mot de passe réinitialisé." };
}

export async function toggleUserActive(formData: FormData): Promise<void> {
  const user = await requireRole("structure_admin", "platform_admin");
  const userId = String(formData.get("user_id") ?? "");
  const active = formData.get("active") === "true";
  if (!userId) return;

  const admin = createServiceClient();
  // Un administrateur ne doit jamais être désactivé depuis l'interface.
  const { data: target } = await admin
    .from("profiles")
    .select("role, structure_id")
    .eq("id", userId)
    .maybeSingle();
  if (!target || target.role === "structure_admin" || target.role === "platform_admin") return;
  // Isolation inter-structures : un admin ne touche qu'aux utilisateurs de sa structure.
  if (user.role !== "platform_admin" && target.structure_id !== user.structureId) return;

  // Un platform_admin n'a pas de structure : le filtre ne doit pas être appliqué
  // dans ce cas, sinon la mise à jour ne touche aucune ligne.
  let query = admin.from("profiles").update({ active }).eq("id", userId);
  if (user.role !== "platform_admin") {
    query = query.eq("structure_id", user.structureId);
  }
  const { error } = await query;
  if (error) {
    console.error("toggle_user_active", error.message, error.code);
    return;
  }
  await logAudit({
    structureId: user.structureId ?? target.structure_id,
    userId: user.id,
    action: active ? "user_activated" : "user_deactivated",
    details: { target_id: userId },
  });
  revalidatePath("/utilisateurs");
}