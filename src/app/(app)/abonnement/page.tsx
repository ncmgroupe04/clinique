import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import ScreenHeader from "../screen-header";
import RenewalForm from "./renewal-form";
import PlanChangePanel from "./plan-change-panel";
import WavePaymentButton from "./wave-payment-button";
import { waveApiConfigured } from "@/lib/wave";

const WAVE_LINK = "https://pay.wave.com/m/M_RllSqNXcTsCF/c/sn/";

export default async function AbonnementPage() {
  await connection();
  const waveEnabled = waveApiConfigured();
  const user = await requireUser();
  if (user.role !== "structure_admin" && user.role !== "platform_admin") {
    redirect("/tableau");
  }
  if (!user.structureId) redirect("/tableau");

  const supabase = createServiceClient();
  const { data: structure } = await supabase
    .from("structures")
    .select("name, plan_id, renewal_plan_id, subscription_ends_at, renewal_requested, renewal_reference, registration_fee_paid")
    .eq("id", user.structureId)
    .maybeSingle();
  // Afficher la formule réellement appliquée (plan_id), pas la première formule active.
  const { data: plan } = structure?.plan_id
    ? await supabase
        .from("subscription_plans")
        .select("name, monthly_price, registration_fee")
        .eq("id", structure.plan_id)
        .maybeSingle()
    : { data: null };

  const { data: availablePlans } = await supabase
    .from("subscription_plans")
    .select("id, name, monthly_price")
    .eq("active", true)
    .eq("is_public", true)
    .gt("monthly_price", 0)
    .order("monthly_price", { ascending: true });

  return (
    <div className="flex flex-1 flex-col gap-[26px]">
      <ScreenHeader title="Abonnement" subtitle="Gérez votre formule et renouvelez votre abonnement." />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <h2 className="text-lg font-extrabold text-ink">Votre formule</h2>
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div>
              <p className="text-[13px] font-semibold text-muted">Formule</p>
              <p className="mt-1 text-xl font-extrabold text-ink">{plan?.name ?? (structure?.plan_id ? "Formule indisponible" : "Essai gratuit 7 jours")}</p>
            </div>
            <div>
              <p className="text-[13px] font-semibold text-muted">{structure?.plan_id ? "Prix mensuel" : "Prix"}</p>
              <p className="mt-1 text-xl font-extrabold text-accent">
                {structure?.plan_id
                  ? `${(plan?.monthly_price ?? 25000).toLocaleString("fr-FR")} F CFA`
                  : "0 F CFA (essai gratuit)"}
              </p>
            </div>
            <div>
              <p className="text-[13px] font-semibold text-muted">Échéance</p>
              <p className="mt-1 text-lg font-bold text-ink">
                {structure?.subscription_ends_at
                  ? new Date(structure.subscription_ends_at).toLocaleDateString("fr-FR")
                  : "—"}
              </p>
            </div>
          </div>
          <div className="mt-5 rounded-xl bg-bg p-4 text-sm text-muted">
            {structure?.renewal_requested
              ? `Paiement déclaré${
                  availablePlans?.find((p) => p.id === structure?.renewal_plan_id)
                    ? ` pour la formule ${availablePlans.find((p) => p.id === structure?.renewal_plan_id)?.name}`
                    : ""
                } (référence : ${structure.renewal_reference ?? "—"}). En attente de validation par l'administrateur.`
              : "Aucune demande de renouvellement en cours."}
          </div>
        </section>

        {waveEnabled ? (
          <section id="changer-de-formule" className="card flex scroll-mt-6 flex-col items-center gap-4">
            <h2 className="text-lg font-extrabold text-ink">Changer de formule</h2>
            <p className="text-center text-sm text-muted">
              Choisissez votre nouvelle formule et payez avec Wave : le paiement est vérifié
              automatiquement et la formule est appliquée dès confirmation.
            </p>
            <WavePaymentButton
              plans={(availablePlans ?? []).map((p) => ({
                id: p.id,
                name: p.name,
                monthly_price: p.monthly_price,
              }))}
              currentPlanId={structure?.plan_id ?? ""}
            />
            <RenewalForm />
          </section>
        ) : (
          <section id="changer-de-formule" className="card flex scroll-mt-6 flex-col items-center gap-4">
            <h2 className="text-lg font-extrabold text-ink">Changer de formule</h2>
            <p className="text-center text-sm text-muted">
              Choisissez la formule souhaitée, réglez son montant avec Wave, puis déclarez la
              référence du paiement : l&apos;administrateur appliquera la nouvelle formule.
            </p>
            <ul className="w-full space-y-2 text-sm">
              {(availablePlans ?? []).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 rounded-xl bg-bg px-3 py-2">
                  <span className="font-bold text-ink">{p.name}</span>
                  <span className="font-extrabold text-accent">
                    {p.monthly_price.toLocaleString("fr-FR")} F CFA / mois
                  </span>
                </li>
              ))}
            </ul>
            <PlanChangePanel
              plans={(availablePlans ?? []).map((p) => ({
                id: p.id,
                name: p.name,
                monthly_price: p.monthly_price,
              }))}
              currentPlanId={structure?.plan_id ?? ""}
              waveLink={WAVE_LINK}
            />
          </section>
        )}
      </div>
    </div>
  );
}
