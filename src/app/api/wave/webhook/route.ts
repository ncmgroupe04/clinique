import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { createServiceClient } from "@/lib/supabase/server";
import { parseWaveEvent, verifyWaveSignature } from "@/lib/wave-signature";

export const dynamic = "force-dynamic";

/**
 * Webhook Wave : seul un événement signé HMAC peut activer un abonnement.
 * Le retour du navigateur sur success_url n'est jamais pris en compte.
 */
export async function POST(request: Request) {
  const secret = process.env.WAVE_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Webhook Wave non configuré." }, { status: 503 });
  }

  // Le corps doit rester brut : toute resérialisation casserait la signature.
  const rawBody = await request.text();
  if (!verifyWaveSignature(rawBody, request.headers.get("wave-signature"), secret)) {
    return NextResponse.json({ error: "Signature invalide." }, { status: 401 });
  }

  const event = parseWaveEvent(rawBody);
  if (!event) return NextResponse.json({ error: "Événement invalide." }, { status: 400 });

  const supabase = createServiceClient();
  // Réservation de l'événement : les doublons et rejoués sont ignorés. En cas
  // d'échec de traitement, la ligne est supprimée pour permettre la retry Wave.
  const { error: claimError } = await supabase
    .from("wave_payment_events")
    .insert({ id: event.id, type: event.type });
  if (claimError) {
    if (claimError.code === "23505") return NextResponse.json({ received: true });
    return NextResponse.json({ error: "Journal des événements indisponible." }, { status: 500 });
  }

  try {
    const reference = event.data.client_reference ?? null;
    const data = event.data;

    if (event.type === "checkout.session.payment_failed") {
      if (reference) {
        await supabase
          .from("wave_payments")
          .update({ status: "failed", completed_at: new Date().toISOString() })
          .eq("client_reference", reference)
          .eq("status", "pending");
        await supabase
          .from("platform_payments")
          .update({ status: "failed", completed_at: new Date().toISOString() })
          .eq("client_reference", reference)
          .eq("status", "pending");
      }
      return NextResponse.json({ received: true });
    }

    if (event.type !== "checkout.session.completed") {
      return NextResponse.json({ received: true });
    }

    if (
      data.payment_status !== "succeeded" ||
      data.checkout_status !== "complete" ||
      data.currency !== "XOF" ||
      !reference ||
      !data.amount
    ) {
      return NextResponse.json({ received: true });
    }

    const { data: payment } = await supabase
      .from("wave_payments")
      .select("id, structure_id, plan_id, amount, status")
      .eq("client_reference", reference)
      .maybeSingle();
    if (!payment) {
      // Factures plateforme : paiement Wave créé par Super Admin, marquage
      // serveur uniquement après signature + montant + idempotence vérifiés.
      const { data: platformPayment } = await supabase
        .from("platform_payments")
        .select("id, invoice_id, amount, status")
        .eq("client_reference", reference)
        .maybeSingle();
      if (platformPayment?.status === "pending") {
        if (Number(data.amount) !== platformPayment.amount) {
          await supabase.from("platform_payments").update({ status: "failed", completed_at: new Date().toISOString() }).eq("id", platformPayment.id);
          await logAudit({ action: "platform_wave_amount_mismatch", details: { client_reference: reference, expected: platformPayment.amount, received: Number(data.amount) } });
          return NextResponse.json({ received: true });
        }
        const now = new Date().toISOString();
        // Un seul paiement peut solder une facture : condition + RETURNING
        // rend le décompte atomique même si deux webhooks arrivent ensemble.
        const { data: invoiceUpdated, error: invoiceError } = await supabase
          .from("platform_invoices")
          .update({ status: "payee", paid_at: now, payment_method: "wave", provider: "wave", provider_reference: data.id })
          .eq("id", platformPayment.invoice_id)
          .eq("status", "en_attente")
          .select("id")
          .maybeSingle();
        if (invoiceError) throw invoiceError;
        if (invoiceUpdated) {
          const { error: paymentError } = await supabase
            .from("platform_payments")
            .update({ status: "succeeded", session_id: data.id, completed_at: now })
            .eq("id", platformPayment.id)
            .eq("status", "pending")
            .select("id")
            .maybeSingle();
          if (paymentError) throw paymentError;
          await logAudit({ action: "platform_wave_payment_verified", details: { invoice_id: platformPayment.invoice_id, client_reference: reference, amount: platformPayment.amount } });
        } else {
          // Un autre paiement a déjà soldé la facture : celui-ci ne doit pas
          // être rejoué ni écraser `provider_reference` ; trace + réconciliation.
          await supabase.from("platform_payments").update({ status: "failed", completed_at: now }).eq("id", platformPayment.id).eq("status", "pending");
          await logAudit({ action: "platform_wave_duplicate_payment", details: { invoice_id: platformPayment.invoice_id, client_reference: reference, amount: platformPayment.amount } });
        }
      }
      return NextResponse.json({ received: true });
    }
    if (payment.status !== "pending") return NextResponse.json({ received: true });
    if (Number(data.amount) !== payment.amount) {
      await supabase
        .from("wave_payments")
        .update({ status: "failed", completed_at: new Date().toISOString() })
        .eq("id", payment.id);
      await logAudit({
        structureId: payment.structure_id,
        action: "wave_payment_amount_mismatch",
        details: { client_reference: reference, expected: payment.amount, received: Number(data.amount) },
      });
      return NextResponse.json({ received: true });
    }

    const { data: structure } = await supabase
      .from("structures")
      .select("plan_id, subscription_ends_at")
      .eq("id", payment.structure_id)
      .maybeSingle();
    if (!structure) return NextResponse.json({ received: true });

    const fields = "id, name, duration_days";
    let { data: plan } = payment.plan_id
      ? await supabase.from("subscription_plans").select(fields).eq("id", payment.plan_id).maybeSingle()
      : { data: null };
    if (!plan) {
      const fallback = await supabase
        .from("subscription_plans")
        .select(fields)
        .eq("id", structure.plan_id ?? "")
        .maybeSingle();
      plan = fallback.data;
    }
    if (!plan && structure.plan_id && !payment.plan_id) {
      // Anciens paiements sans formule explicite : formule appliquée, jamais
      // de repli silencieux vers « Standard ».
      const fallback = await supabase
        .from("subscription_plans")
        .select(fields)
        .eq("id", structure.plan_id)
        .maybeSingle();
      plan = fallback.data;
    }
    if (!plan) {
      await supabase.from("wave_payment_events").delete().eq("id", event.id);
      return NextResponse.json({ error: "Formule introuvable." }, { status: 500 });
    }

    const durationDays = Math.min(365, Math.max(1, plan.duration_days || 30));
    const currentEnd = structure.subscription_ends_at
      ? new Date(structure.subscription_ends_at).getTime()
      : 0;
    const base = Math.max(Date.now(), Number.isFinite(currentEnd) ? currentEnd : 0);
    const endsAt = new Date(base + durationDays * 86_400_000).toISOString();

    const { error: updateError } = await supabase
      .from("structures")
      .update({
        plan: plan.name,
        plan_id: plan.id,
        subscription_ends_at: endsAt,
        renewal_requested: false,
        renewal_reference: null,
      })
      .eq("id", payment.structure_id);
    if (updateError) throw updateError;

    await supabase
      .from("wave_payments")
      .update({
        status: "succeeded",
        session_id: data.id,
        completed_at: new Date().toISOString(),
      })
      .eq("id", payment.id);
    await supabase
      .from("wave_payment_events")
      .update({ payment_id: payment.id })
      .eq("id", event.id);

    await logAudit({
      structureId: payment.structure_id,
      action: "wave_payment_verified",
      details: {
        client_reference: reference,
        amount: payment.amount,
        plan: plan.name,
        duration_days: durationDays,
      },
    });
    return NextResponse.json({ received: true });
  } catch {
    // Libère l'événement : Wave pourra le rejouer après une panne passagère.
    await supabase.from("wave_payment_events").delete().eq("id", event.id);
    return NextResponse.json({ error: "Traitement différé." }, { status: 500 });
  }
}
