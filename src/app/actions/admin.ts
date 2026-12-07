"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/audit";

export async function toggleStructureActive(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin");

  const id = String(formData.get("id") ?? "");
  const active = formData.get("active") === "true";
  if (!id) return;

  const supabase = createServiceClient();
  await supabase
    .from("structures")
    .update({ active: !active })
    .eq("id", id);
  await logAudit({
    structureId: id,
    userId: user.id,
    action: active ? "structure_deactivated" : "structure_activated",
    details: { structure_id: id },
  });

  revalidatePath("/admin");
}

export async function updateSubscription(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin");

  const id = String(formData.get("id") ?? "");
  if (!id) return;

  // En mode manuel (sans API Wave), l'admin doit confirmer avoir vérifié le
  // paiement dans le portail marchand. La case est obligatoire côté serveur.
  if (formData.get("wave_verified") !== "true") return;

  const supabase = createServiceClient();
  const { data: structure } = await supabase
    .from("structures")
    .select("plan_id, subscription_ends_at")
    .eq("id", id)
    .eq("renewal_requested", true)
    .maybeSingle();
  if (!structure) return;

  const fields = "id, name, duration_days";
  // Aucun repli vers « Standard » : la formule payée doit être choisie et
  // appliquée explicitement avant validation. Formule vide / introuvable = refus.
  const { data: plan } = structure.plan_id
    ? await supabase.from("subscription_plans").select(fields).eq("id", structure.plan_id).maybeSingle()
    : { data: null };
  if (!plan) return;

  // La durée vient de la formule payée, jamais d'une valeur fixe de 30 jours.
  const durationDays = Math.min(365, Math.max(1, plan.duration_days || 30));
  const currentEnd = structure.subscription_ends_at
    ? new Date(structure.subscription_ends_at).getTime()
    : 0;
  const base = Math.max(Date.now(), Number.isFinite(currentEnd) ? currentEnd : 0);
  const endsAt = new Date(base + durationDays * 86_400_000).toISOString();

  // Conditionné à renewal_requested : une demande ne peut être validée qu'une fois.
  const { data: renewed, error } = await supabase
    .from("structures")
    .update({
      plan: plan.name,
      plan_id: plan.id,
      subscription_ends_at: endsAt,
      renewal_requested: false,
      renewal_reference: null,
    })
    .eq("id", id)
    .eq("renewal_requested", true)
    .select("id")
    .maybeSingle();
  if (error) console.error("update_subscription", error.message);
  if (!renewed) return; // déjà validée

  await logAudit({
    structureId: id,
    userId: user.id,
    action: "subscription_updated",
    details: { structure_id: id, plan: plan.name, duration_days: durationDays, verified_in_portal: true },
  });

  revalidatePath("/admin");
}

export async function toggleSuspended(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin");

  const id = String(formData.get("id") ?? "");
  const suspended = formData.get("suspended") === "true";
  if (!id) return;

  const supabase = createServiceClient();
  await supabase
    .from("structures")
    .update({ suspended: !suspended })
    .eq("id", id);
  await logAudit({
    structureId: id,
    userId: user.id,
    action: suspended ? "structure_suspended" : "structure_unsuspended",
    details: { structure_id: id },
  });

  revalidatePath("/admin");
}

export async function toggleRegistrationFee(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin");

  const id = String(formData.get("id") ?? "");
  const paid = formData.get("paid") === "true";
  if (!id) return;

  const supabase = createServiceClient();
  await supabase
    .from("structures")
    .update({ registration_fee_paid: !paid })
    .eq("id", id);
  await logAudit({
    structureId: id,
    userId: user.id,
    action: paid ? "registration_fee_invalidated" : "registration_fee_validated",
    details: { structure_id: id },
  });

  revalidatePath("/admin");
}

function isIntegerAtLeast(value: number, minimum = 0): boolean {
  return Number.isInteger(value) && value >= minimum;
}

export async function createPlan(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin");

  const name = String(formData.get("name") ?? "").trim();
  const monthlyPriceRaw = formData.get("monthly_price");
  const monthlyPrice = monthlyPriceRaw === null || monthlyPriceRaw === "" ? NaN : Number(monthlyPriceRaw);
  const registrationFeeRaw = formData.get("registration_fee");
  const registrationFee = registrationFeeRaw === null || registrationFeeRaw === "" ? 0 : Number(registrationFeeRaw);
  const trialDaysRaw = formData.get("trial_days");
  const trialDays = trialDaysRaw === null || trialDaysRaw === "" ? 0 : Number(trialDaysRaw);
  const annualDiscountRaw = formData.get("annual_discount_percent");
  const annualDiscountPercent = annualDiscountRaw === null || annualDiscountRaw === "" ? 0 : Number(annualDiscountRaw);
  const durationDaysRaw = formData.get("duration_days");
  const durationDays = durationDaysRaw === null || durationDaysRaw === "" ? NaN : Number(durationDaysRaw);
  const maxCashiersRaw = formData.get("max_cashiers");
  const maxCashiers = maxCashiersRaw === null || maxCashiersRaw === "" ? null : Number(maxCashiersRaw);
  const maxDocteursRaw = formData.get("max_docteurs");
  const maxDocteurs = maxDocteursRaw === null || maxDocteursRaw === "" ? null : Number(maxDocteursRaw);
  const isUnlimited = formData.get("is_unlimited") === "true";
  const isPublic = formData.get("is_public") === "true";
  const maxDocumentsRaw = formData.get("max_documents_per_month");
  const maxDocuments = maxDocumentsRaw === null || maxDocumentsRaw === "" ? null : Number(maxDocumentsRaw);
  const features = formData.getAll("features").map(String);
  if (
    !name ||
    !isIntegerAtLeast(monthlyPrice, 0) ||
    !isIntegerAtLeast(durationDays, 1) ||
    !isIntegerAtLeast(registrationFee, 0) ||
    !isIntegerAtLeast(trialDays, 0) ||
    !isIntegerAtLeast(annualDiscountPercent, 0) ||
    annualDiscountPercent > 100 ||
    (maxCashiers !== null && !isIntegerAtLeast(maxCashiers, 0)) ||
    (maxDocteurs !== null && !isIntegerAtLeast(maxDocteurs, 0)) ||
    (maxDocuments !== null && !isIntegerAtLeast(maxDocuments, 1))
  ) return;

  const supabase = createServiceClient();
  const { data: created, error } = await supabase.from("subscription_plans").insert({
    name,
    monthly_price: monthlyPrice,
    registration_fee: registrationFee,
    trial_days: trialDays,
    annual_discount_percent: annualDiscountPercent,
    duration_days: durationDays,
    max_cashiers: isUnlimited ? null : maxCashiers,
    max_docteurs: isUnlimited ? null : maxDocteurs,
    is_unlimited: isUnlimited,
    is_public: isPublic,
    max_documents_per_month: isUnlimited ? null : maxDocuments,
    features,
  }).select("id").single();
  if (error) return;
  if (!created) return;
  const { error: historyError } = await supabase
    .from("plan_price_history")
    .insert({ plan_id: created.id, monthly_price: monthlyPrice, registration_fee: registrationFee, recorded_by: user.id, reason: "Création" });
  if (historyError) {
    await supabase.from("subscription_plans").delete().eq("id", created.id);
    return;
  }
  await logAudit({
    userId: user.id,
    action: "plan_created",
    details: { name, monthly_price: monthlyPrice, is_public: isPublic },
  });

  revalidatePath("/admin");
  revalidateTag("plans", "max");
}

export async function updatePlan(
  _prev: { message?: string; success?: boolean } | null,
  formData: FormData,
): Promise<{ message?: string; success?: boolean }> {
  const user = await requireRole("platform_admin");
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  if (!id || !name) return { message: "Champs requis." };

  const monthlyPriceRaw = formData.get("monthly_price");
  const monthlyPrice = monthlyPriceRaw === null || monthlyPriceRaw === "" ? NaN : Number(monthlyPriceRaw);
  const registrationFeeRaw = formData.get("registration_fee");
  const registrationFee = registrationFeeRaw === null || registrationFeeRaw === "" ? 0 : Number(registrationFeeRaw);
  const trialDaysRaw = formData.get("trial_days");
  const trialDays = trialDaysRaw === null || trialDaysRaw === "" ? 0 : Number(trialDaysRaw);
  const annualDiscountRaw = formData.get("annual_discount_percent");
  const annualDiscountPercent = annualDiscountRaw === null || annualDiscountRaw === "" ? 0 : Number(annualDiscountRaw);
  const durationDaysRaw = formData.get("duration_days");
  const durationDays = durationDaysRaw === null || durationDaysRaw === "" ? NaN : Number(durationDaysRaw);
  const maxCashiersRaw = formData.get("max_cashiers");
  const maxCashiers = maxCashiersRaw === null || maxCashiersRaw === "" ? null : Number(maxCashiersRaw);
  const maxDocteursRaw = formData.get("max_docteurs");
  const maxDocteurs = maxDocteursRaw === null || maxDocteursRaw === "" ? null : Number(maxDocteursRaw);
  const isUnlimited = formData.get("is_unlimited") === "true";
  const isPublic = formData.get("is_public") === "true";
  const maxDocumentsRaw = formData.get("max_documents_per_month");
  const maxDocuments = maxDocumentsRaw === null || maxDocumentsRaw === "" ? null : Number(maxDocumentsRaw);
  const features = formData.getAll("features").map(String);
  if (
    !isIntegerAtLeast(monthlyPrice, 0) ||
    !isIntegerAtLeast(durationDays, 1) ||
    !isIntegerAtLeast(registrationFee, 0) ||
    !isIntegerAtLeast(trialDays, 0) ||
    !isIntegerAtLeast(annualDiscountPercent, 0) ||
    annualDiscountPercent > 100 ||
    (maxCashiers !== null && !isIntegerAtLeast(maxCashiers, 0)) ||
    (maxDocteurs !== null && !isIntegerAtLeast(maxDocteurs, 0)) ||
    (maxDocuments !== null && !isIntegerAtLeast(maxDocuments, 1))
  ) return { message: "Valeurs invalides." };

  const supabase = createServiceClient();
  const { data: previous, error: previousError } = await supabase
    .from("subscription_plans")
    .select("monthly_price, registration_fee")
    .eq("id", id)
    .maybeSingle();
  if (previousError) return { message: "Mise à jour impossible." };
  if (!previous) return { message: "Formule introuvable." };
  const { data: updated, error } = await supabase
    .from("subscription_plans")
    .update({
      name,
      monthly_price: monthlyPrice,
      registration_fee: registrationFee,
      trial_days: trialDays,
      annual_discount_percent: annualDiscountPercent,
      duration_days: durationDays,
      max_cashiers: isUnlimited ? null : maxCashiers,
      max_docteurs: isUnlimited ? null : maxDocteurs,
      is_unlimited: isUnlimited,
      is_public: isPublic,
      max_documents_per_month: isUnlimited ? null : maxDocuments,
      features,
    })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) return { message: "Mise à jour impossible." };
  if (!updated) return { message: "Formule introuvable." };
  if (previous?.monthly_price !== monthlyPrice || previous?.registration_fee !== registrationFee) {
    const { error: historyError } = await supabase
      .from("plan_price_history")
      .insert({ plan_id: id, monthly_price: monthlyPrice, registration_fee: registrationFee, recorded_by: user.id, reason: "Mise à jour" });
    if (historyError) {
      await logAudit({ userId: user.id, action: "plan_price_history_failed", details: { plan_id: id, name, monthly_price: monthlyPrice } });
      revalidatePath("/admin/formules");
      revalidateTag("plans", "max");
      return { message: "Mise à jour appliquée mais historique non enregistré ; vérification requise." };
    }
  }
  await logAudit({
    userId: user.id,
    action: "plan_updated",
    details: { plan_id: id, name, monthly_price: monthlyPrice },
  });

  revalidatePath("/admin/formules");
  revalidateTag("plans", "max");
  return { success: true, message: "Formule mise à jour." };
}

export async function togglePlanActive(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin");

  const id = String(formData.get("id") ?? "");
  const active = formData.get("active") === "true";
  if (!id) return;

  const supabase = createServiceClient();
  await supabase.from("subscription_plans").update({ active: !active }).eq("id", id);
  await logAudit({
    userId: user.id,
    action: active ? "plan_deactivated" : "plan_activated",
    details: { plan_id: id },
  });

  revalidatePath("/admin");
  revalidateTag("plans", "max");
}

export async function validateRegistration(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin");
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const endsAt = new Date();
  endsAt.setDate(endsAt.getDate() + 30);
  const supabase = createServiceClient();
  const { error } = await supabase
    .from("structures")
    .update({ registration_fee_paid: true, active: true, suspended: false, subscription_ends_at: endsAt.toISOString() })
    .eq("id", id);
  if (error) {
    console.error("registration_validated_update", error.message);
    return;
  }
  await logAudit({
    structureId: id,
    userId: user.id,
    action: "registration_validated",
    details: { structure_id: id, subscription_ends_at: endsAt.toISOString() },
  });

  revalidatePath("/admin/inscriptions");
  revalidatePath("/admin");
}

export async function rejectRegistration(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin");
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const supabase = createServiceClient();
  const { error } = await supabase.from("structures").update({ active: false, suspended: true }).eq("id", id);
  if (error) {
    console.error("registration_rejected_update", error.message);
    return;
  }
  await logAudit({
    structureId: id,
    userId: user.id,
    action: "registration_rejected",
    details: { structure_id: id },
  });

  revalidatePath("/admin/inscriptions");
  revalidatePath("/admin");
}

export async function deletePlan(formData: FormData): Promise<void> {
  const user = await requireRole("platform_admin");

  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const supabase = createServiceClient();
  const { data: standard } = await supabase
    .from("subscription_plans")
    .select("id")
    .neq("id", id)
    .limit(1)
    .maybeSingle();
  if (standard?.id) {
    await supabase.from("structures").update({ plan_id: standard.id }).eq("plan_id", id);
  }
  await supabase.from("subscription_plans").delete().eq("id", id);
  await logAudit({
    userId: user.id,
    action: "plan_deleted",
    details: { plan_id: id },
  });

  revalidatePath("/admin");
  revalidateTag("plans", "max");
}

export async function updateStructurePlan(formData: FormData): Promise<{ success: boolean; message?: string }> {
  const user = await requireRole("platform_admin");

  const id = String(formData.get("structure_id") ?? "");
  const planId = String(formData.get("plan_id") ?? "").trim();
  if (!id) return { success: false, message: "Structure requise." };

  const supabase = createServiceClient();

  // Une formule vide remet la structure à « Aucune formule » (plan_id = null).
  let plan: { id: string; name: string } | null = null;
  if (planId) {
    const { data } = await supabase.from("subscription_plans").select("id, name").eq("id", planId).maybeSingle();
    if (!data) return { success: false, message: "Formule introuvable." };
    plan = data;
  }

  const { error } = await supabase.from("structures").update({ plan_id: planId || null }).eq("id", id);
  if (error) return { success: false, message: "Impossible de mettre à jour la structure." };

  await logAudit({
    structureId: id,
    userId: user.id,
    action: "plan_updated",
    details: { structure_id: id, plan_id: planId || null, plan_name: plan?.name ?? null },
  });

  revalidatePath("/admin");
  revalidatePath("/admin/structures");

  return { success: true };
}
