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
};

export const getCurrentUser = async (): Promise<CurrentUser | null> => {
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

  return {
    id: user.id,
    email: user.email ?? "",
    role: profile.role as Role,
    structureId: profile.structure_id,
    fullName: profile.full_name ?? null,
    suspended,
  };
};

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion");
  if (user.suspended) redirect("/suspendu");
  return user;
}

export async function requireRole(...roles: Role[]): Promise<CurrentUser> {
  const user = await requireUser();
  if (!roles.includes(user.role)) redirect("/tableau");
  return user;
}