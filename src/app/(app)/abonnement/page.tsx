import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import ScreenHeader from "../screen-header";
import PlanChangePanel from "./plan-change-panel";
import WavePaymentButton from "./wave-payment-button";
import WaveQr from "./wave-qr";
import { waveApiConfigured } from "@/lib/wave";

const WAVE_LINK = "https://pay.wave.com/m/M_RllSqNXcTsCF/c/sn/";

const LABEL = "text-[10.5px] font-extrabold uppercase tracking-[1.2px] text-[#8CA1AC]";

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

  const renewalPlanName = availablePlans?.find((p) => p.id === structure?.renewal_plan_id)?.name;
  const planOptions = (availablePlans ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    monthly_price: p.monthly_price,
  }));

  return (
    <div className="flex flex-1 flex-col gap-5">
      <ScreenHeader title="Abonnement" subtitle="Votre formule, vos paiements, en un seul endroit." />

      {/* ---------------- Formule actuelle ---------------- */}
      <section className="card">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#DFF3EF] text-[#0B5F54]">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="2" y="5" width="20" height="14" rx="2" />
                <path d="M2 10h20" />
              </svg>
            </span>
            <div className="min-w-0">
              <p className={LABEL}>Formule actuelle</p>
              <p className="truncate text-2xl font-extrabold leading-tight text-ink">
                {plan?.name ?? (structure?.plan_id ? "Formule indisponible" : "Essai gratuit 7 jours")}
              </p>
            </div>
          </div>

          <div className="hidden h-10 w-px bg-border sm:block" />

          <div>
            <p className={LABEL}>{structure?.plan_id ? "Prix mensuel" : "Prix"}</p>
            <p className="mt-0.5 text-lg font-extrabold text-accent">
              {structure?.plan_id
                ? `${(plan?.monthly_price ?? 25000).toLocaleString("fr-FR")} F CFA`
                : "0 F CFA"}
            </p>
          </div>

          <div>
            <p className={LABEL}>Échéance</p>
            <p className="mt-0.5 text-lg font-bold text-ink">
              {structure?.subscription_ends_at
                ? new Date(structure.subscription_ends_at).toLocaleDateString("fr-FR")
                : "—"}
            </p>
          </div>

          <span
            className={`ml-auto rounded-full px-3 py-1.5 text-[11px] font-extrabold ${
              structure?.renewal_requested
                ? "bg-[#FFF7E6] text-[#8A5A00]"
                : "bg-[#DFF3EF] text-[#0B5F54]"
            }`}
          >
            {structure?.renewal_requested ? "RENOUVELLEMENT EN ATTENTE" : "ABONNEMENT EN COURS"}
          </span>
        </div>

        {structure?.renewal_requested ? (
          <p className="mt-4 rounded-xl bg-[#FFF7E6] px-4 py-3 text-sm font-semibold text-[#8A5A00]">
            Paiement déclaré{renewalPlanName ? ` pour la formule ${renewalPlanName}` : ""} (référence :{" "}
            {structure.renewal_reference ?? "—"}). En attente de validation par l&apos;administrateur.
          </p>
        ) : null}
      </section>

      {/* ---------------- Changer de formule + paiement ---------------- */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <section id="changer-de-formule" className="card scroll-mt-6">
          <h2 className="text-lg font-extrabold text-ink">Changer de formule</h2>
          <p className="mt-1 text-sm text-muted">
            Choisissez votre formule, réglez son montant avec Wave, puis déclarez la référence du
            paiement : l&apos;administrateur appliquera la nouvelle formule.
          </p>
          <div className="mt-4">
            <PlanChangePanel plans={planOptions} currentPlanId={structure?.plan_id ?? ""} />
          </div>
        </section>

        <section className="card flex flex-col items-center gap-4">
          <h2 className="w-full text-lg font-extrabold text-ink">Payer avec Wave</h2>
          {waveEnabled ? (
            <>
              <p className="w-full text-sm text-muted">
                Le paiement est vérifié automatiquement auprès de Wave : votre formule est
                appliquée dès confirmation.
              </p>
              <WavePaymentButton plans={planOptions} currentPlanId={structure?.plan_id ?? ""} />
            </>
          ) : (
            <>
              <p className="w-full text-sm text-muted">
                Scannez le code ou ouvrez Wave pour régler le montant de la formule choisie, puis
                déclarez la référence dans « Changer de formule ».
              </p>
              <div className="rounded-2xl bg-white p-4 shadow-sm">
                <WaveQr url={WAVE_LINK} />
              </div>
              <a
                href={WAVE_LINK}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-2"
                style={{ height: 48, borderRadius: 14, background: "#0aa5d8", color: "#fff", fontWeight: 700, fontSize: 14, padding: "0 16px" }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M15 3h6v6M10 14L21 3M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5" />
                </svg>
                Ouvrir Wave
              </a>
              <p className="break-all text-center text-xs text-muted">{WAVE_LINK}</p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
