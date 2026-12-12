import { createServiceClient } from "@/lib/supabase/server";
import { PLAN_FEATURES, planIncludesFeature } from "@/lib/plan-features";

/** Vrai si la fonctionnalité est incluse dans la formule de la structure. */
export async function hasPlanFeature(structureId: string, feature: string): Promise<boolean> {
  const admin = createServiceClient();
  const { data: structure } = await admin.from("structures").select("plan_id").eq("id", structureId).maybeSingle();
  if (!structure?.plan_id) return true; // période d'essai / formule ami
  const { data: plan } = await admin.from("subscription_plans").select("features, is_unlimited").eq("id", structure.plan_id).maybeSingle();
  if (!plan) return false; // échec fermé
  if (plan.is_unlimited) return true;
  const features = Array.isArray(plan.features) ? (plan.features as string[]) : [];
  // Une liste vide n'autorise rien.
  return planIncludesFeature(features, feature);
}

/** Nom de la formule de la structure (null pendant l'essai ou si introuvable). */
export async function getStructurePlanName(structureId: string): Promise<string | null> {
  const admin = createServiceClient();
  const { data: structure } = await admin.from("structures").select("plan_id").eq("id", structureId).maybeSingle();
  if (!structure?.plan_id) return null;
  const { data: plan } = await admin
    .from("subscription_plans")
    .select("name")
    .eq("id", structure.plan_id)
    .maybeSingle();
  return (plan?.name as string | null) ?? null;
}

/** Vérifie qu'une fonctionnalité est incluse dans la formule de la structure. */
export async function assertPlanFeature(structureId: string, feature: string): Promise<void> {
  if (!(await hasPlanFeature(structureId, feature))) {
    const label = PLAN_FEATURES.find((f) => f.value === feature)?.label ?? feature;
    throw new Error(
      `« ${label} » n'est pas disponible avec votre formule actuelle. Passez à une formule supérieure (Standard ou Pro) pour en profiter.`,
    );
  }
}

/** Vérifie une limite numérique de formule (ex. max_cashiers). */
export async function assertPlanLimit(structureId: string, kind: "cashier" | "docteur"): Promise<void> {
  const admin = createServiceClient();
  const { data: structure } = await admin.from("structures").select("plan_id").eq("id", structureId).maybeSingle();
  if (!structure?.plan_id) return;
  const col = kind === "cashier" ? "max_cashiers" : "max_docteurs";
  const { data: plan } = await admin.from("subscription_plans").select(`${col}, is_unlimited`).eq("id", structure.plan_id).maybeSingle();
  if (!plan) throw new Error("Formule introuvable."); // échec fermé
  if (plan.is_unlimited) return;
  const max = (plan as Record<string, number | null>)[col];
  if (max === null) return;
  const { count } = await admin
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("structure_id", structureId)
    .eq("role", kind === "cashier" ? "cashier" : "docteur")
    .eq("active", true);
  if ((count ?? 0) >= (max ?? 0)) {
    throw new Error(`Limite de ${kind}s atteinte pour votre formule.`);
  }
}
