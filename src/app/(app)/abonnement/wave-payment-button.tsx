"use client";

import { useActionState, useEffect } from "react";
import SelectField from "@/components/select-field";
import { startWavePayment, type WavePaymentState } from "@/app/actions/subscription-owner";

export type WavePaymentPlan = {
  id: string;
  name: string;
  monthly_price: number;
};

export default function WavePaymentButton({
  plans = [],
  currentPlanId = "",
}: {
  plans?: WavePaymentPlan[];
  currentPlanId?: string | null;
}) {
  const [state, action, pending] = useActionState<WavePaymentState, FormData>(
    startWavePayment,
    undefined,
  );

  // Wave exige que wave_launch_url soit ouvert par le navigateur (pas en webview).
  useEffect(() => {
    if (state?.success && state.url) window.location.href = state.url;
  }, [state]);

  const selectedCurrent = currentPlanId && plans.some((p) => p.id === currentPlanId) ? currentPlanId : "";
  const defaultPlanId = selectedCurrent || plans[0]?.id || "";

  return (
    <form action={action} className="w-full space-y-3">
      <label className="block text-xs font-semibold text-muted" htmlFor="wave-plan">
        Formule à payer
      </label>
      <SelectField
        id="wave-plan"
        name="planId"
        className="input w-full"
        defaultValue={defaultPlanId}
        disabled={plans.length === 0 || pending}
        required
        options={plans.length === 0
          ? [{ value: "", label: "Aucune formule payante disponible" }]
          : plans.map((p) => ({ value: p.id, label: `${p.name} · ${p.monthly_price.toLocaleString("fr-FR")} F CFA / mois` }))}
      />
      <button
        type="submit"
        disabled={pending || plans.length === 0}
        className="inline-flex w-full items-center justify-center"
        style={{ height: 48, borderRadius: 14, background: "#0aa5d8", color: "#fff", fontWeight: 700, fontSize: 14, padding: "0 16px" }}
      >
        {pending ? "Préparation du paiement…" : "Payer avec Wave"}
      </button>
      {state?.message && (
        <p className={`mt-2 text-center text-xs ${state.success ? "text-accent" : "text-danger"}`}>
          {state.message}
        </p>
      )}
    </form>
  );
}
