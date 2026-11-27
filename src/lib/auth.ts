import "server-only";
import { redirect } from "next/navigation";
import { createClient, createServiceClient } from "@/lib/supabase/server";

export type Role = "platform_admin" | "structure_admin" | "cashier" | "docteur";

export type CurrentUser = {
  id: string;
  email: string;
  role: Role;
  structureId: string | null;
  fullName: string | null;
  /** Structure désactivée, suspendue ou abonnement expiré. */
  suspended: boolean;
  /** Administrateur connecté sans second facteur validé. */
  needsMfa: boolean;
};

export const getCurrentUser = async (
  options?: { allowMfaPending?: boolean },
): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  // Lecture via service_role : la RLS cache le profil d'un compte suspendu,
  // ce qui empêcherait d'afficher la page « suspendu » au lieu de refuser l'accès.
  const admin = createServiceClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("structure_id, role, full_name, active")
    .eq("id", user.id)
    .maybeSingle();

  // Un compte désactivé ne doit plus pouvoir agir, y compris via les actions
  // qui utilisent le client de service (la RLS ne s'applique plus à ce client).
  if (!profile || !profile.active) return null;

  let suspended = false;
  if (profile.structure_id) {
    const { data: structure } = await admin
      .from("structures")
      .select("active, suspended, subscription_ends_at")
      .eq("id", profile.structure_id)
      .maybeSingle();
    const expired = structure?.subscription_ends_at
      ? new Date(structure.subscription_ends_at).getTime() < Date.now()
      : false;
    suspended = !structure || !structure.active || structure.suspended || expired;
  }

  // Le contrôle AAL est centralisé ici : les routes API appellent directement
  // getCurrentUser(), sans passer par requireRole().
  let needsMfa = false;
  // Le code MFA est exigé pour les comptes administrateurs (super admin et
  // admin de structure). Les caissiers et docteurs n'en ont pas.
  if (profile.role === "platform_admin" || profile.role === "structure_admin") {
    const { data: assurance } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    needsMfa = assurance?.currentLevel !== "aal2";
    if (needsMfa && !options?.allowMfaPending) return null;
  }

  return {
    id: user.id,
    email: user.email ?? "",
    role: profile.role as Role,
    structureId: profile.structure_id,
    fullName: profile.full_name ?? null,
    suspended,
    needsMfa,
  };
};

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser({ allowMfaPending: true });
  if (!user) redirect("/connexion");
  if (user.suspended) redirect("/suspendu");
  if (user.needsMfa) redirect("/mfa-inscription");
  return user;
}

export async function requireRole(...roles: Role[]): Promise<CurrentUser> {
  const user = await requireUser();
  if (!roles.includes(user.role)) redirect("/tableau");

  // Les administrateurs doivent avoir validé un second facteur.
  if (user.role === "platform_admin" || user.role === "structure_admin") {
    const supabase = await createClient();
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (data?.currentLevel !== "aal2") redirect("/mfa-inscription");
  }
  return user;
}