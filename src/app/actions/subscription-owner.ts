"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/audit";
import {
  createWaveCheckout,
  newWaveClientReference,
  siteUrl,
  waveApiConfigured,
} from "@/lib/wave";

export type RenewalState = { message?: string; success?: boolean } | undefined;
export type WavePaymentState = {
  message?: string;
  success?: boolean;
  url?: string;
} | undefined;

export async function declareRenewalPayment(
  _prev: RenewalState,
  formData: FormData,
): Promise<RenewalState> {
  const user = await requireRole("structure_admin", "platform_admin");
  if (!user.structureId) return { message: "Aucune structure associée." };

  const reference = String(formData.get("reference") ?? "").trim();
  if (reference.length < 3 || reference.length > 64) {
    return { message: "Référence de paiement requise (entre 3 et 64 caractères)." };
  }

  const supabase = createServiceClient();

  // Formule demandée (facultative) : elle doit exister, être publique et
  // payante. Aucun montant n'est accepté du navigateur, seulement l'id.
  const requestedPlanId = String(formData.get("planId") ?? "").trim();
  let requestedPlanName = "";
  if (requestedPlanId) {
    const { data: plan } = await supabase
      .from("subscription_plans")
      .select("name, active, is_public, monthly_price")
      .eq("id", requestedPlanId)
      .maybeSingle();
    if (!plan || !plan.active || !plan.is_public || plan.monthly_price <= 0) {
      return { message: "Formule invalide." };
    }
    requestedPlanName = plan.name;
  }

  // Pas d'écrasement : une demande déjà en attente ou déjà validée reste
  // immuable jusqu'à ce que l'administrateur la traite.
  const { data: updated } = await supabase
    .from("structures")
    .update({
      renewal_requested: true,
      renewal_reference: reference,
      renewal_plan_id: requestedPlanId || null,
    })
    .eq("id", user.structureId)
    .eq("renewal_requested", false)
    .select("id")
    .maybeSingle();
  if (!updated) {
    return { message: "Une demande est déjà en attente de validation." };
  }
  await logAudit({
    structureId: user.structureId,
    userId: user.id,
    action: "renewal_payment_declared",
    details: { reference, plan_id: requestedPlanId || null },
  });

  revalidatePath("/abonnement");
  return {
    success: true,
    message: requestedPlanName
      ? `Paiement déclaré pour la formule ${requestedPlanName}. Votre abonnement sera validé après vérification.`
      : "Paiement déclaré. Votre abonnement sera validé après vérification.",
  };
}

/**
 * Crée une session Checkout Wave pour la formule réellement appliquée à la structure.
 * Le montant vient de la base : aucun montant n'est accepté côté navigateur.
 */
export async function startWavePayment(
  _prev: WavePaymentState,
  formData: FormData,
): Promise<WavePaymentState> {
  void _prev;
  const user = await requireRole("structure_admin", "platform_admin");
  if (!user.structureId) return { message: "Aucune structure associée." };
  if (!waveApiConfigured()) {
    return { message: "Paiement en ligne indisponible. Utilisez la déclaration manuelle." };
  }

  const supabase = createServiceClient();
  const { data: structure } = await supabase
    .from("structures")
    .select("plan_id")
    .eq("id", user.structureId)
    .maybeSingle();
  if (!structure) return { message: "Structure introuvable." };

  // La formule vient du formulaire (choix explicite) ou de la formule déjà
  // appliquée ; aucun repli silencieux vers « Standard ». La requête client
  // ne fixe que l'identifiant : prix et formule sont relus en base.
  const selectedPlanId = String(formData.get("planId") ?? "").trim();
  const planId = selectedPlanId || structure.plan_id || null;
  const fields = "id, name, monthly_price";
  let plan = null;
  if (planId) {
    const result = await supabase
      .from("subscription_plans")
      .select(fields)
      .eq("id", planId)
      .eq("active", true)
      .eq("is_public", true)
      .maybeSingle();
    plan = result.data;
  }
  if (!plan || !planId || plan.monthly_price <= 0) {
    return { message: "Choisissez une formule payante active avant de payer." };
  }

  const clientReference = newWaveClientReference(user.structureId);
  const { error: insertError } = await supabase.from("wave_payments").insert({
    structure_id: user.structureId,
    client_reference: clientReference,
    plan_id: planId,
    amount: plan.monthly_price,
  });
  if (insertError) return { message: "Impossible de préparer le paiement. Réessayez." };

  try {
    const base = await siteUrl();
    const checkout = await createWaveCheckout({
      amount: plan.monthly_price,
      clientReference,
      successUrl: `${base}/abonnement?wave=success`,
      errorUrl: `${base}/abonnement?wave=error`,
    });
    await supabase
      .from("wave_payments")
      .update({ session_id: checkout.id })
      .eq("client_reference", clientReference);
    await logAudit({
      structureId: user.structureId,
      userId: user.id,
      action: "wave_checkout_created",
      details: { client_reference: clientReference, amount: plan.monthly_price, plan: plan.name },
    });
    return { success: true, url: checkout.wave_launch_url };
  } catch {
    await supabase
      .from("wave_payments")
      .update({ status: "failed" })
      .eq("client_reference", clientReference);
    return {
      message: "Wave est momentanément indisponible. Réessayez ou déclarez le paiement manuellement.",
    };
  }
}
