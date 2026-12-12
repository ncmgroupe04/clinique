"use client";

import { useActionState, useState } from "react";
import { declareRenewalPayment, type RenewalState } from "@/app/actions/subscription-owner";

export type PlanOption = { id: string; name: string; monthly_price: number };

/**
 * Sélecteur de formule + déclaration du paiement Wave. Le montant affiché
 * vient du plan choisi, jamais du navigateur ; seule la référence de
 * transaction est saisie.
 */
export default function PlanChangePanel({
  plans,
  currentPlanId,
}: {
  plans: PlanOption[];
  currentPlanId: string;
}) {
  const [selected, setSelected] = useState(currentPlanId || plans[0]?.id || "");
  const [state, action, pending] = useActionState<RenewalState, FormData>(
    declareRenewalPayment,
    undefined,
  );
  const selectedPlan = plans.find((plan) => plan.id === selected);

  return (
    <>
      <div role="radiogroup" aria-label="Formule souhaitée" className="w-full space-y-2">
        {plans.map((plan) => {
          const isSelected = plan.id === selected;
          const isCurrent = plan.id === currentPlanId;
          return (
            <button
              key={plan.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => setSelected(plan.id)}
              className="flex w-full items-center justify-between gap-3 rounded-xl border-[1.5px] px-3 py-2 text-left text-sm transition-colors"
              style={{
                borderColor: isSelected ? "#0B7A6B" : "#E2EAEF",
                background: isSelected ? "#DFF3EF" : "#fff",
              }}
            >
              <span className="font-bold text-ink">
                {plan.name}
                {isCurrent ? <span className="ml-1.5 text-[11px] font-semibold text-muted">(actuelle)</span> : null}
              </span>
              <span className="shrink-0 font-extrabold text-accent">
                {plan.monthly_price.toLocaleString("fr-FR")} F CFA / mois
              </span>
            </button>
          );
        })}
      </div>

      <form action={action} className="w-full space-y-3 border-t border-border pt-4">
        <input type="hidden" name="planId" value={selected} />
        <p className="text-sm font-semibold text-ink">
          Montant à régler :{" "}
          {selectedPlan ? `${selectedPlan.monthly_price.toLocaleString("fr-FR")} F CFA` : "—"}
        </p>
        <label className="lbl" htmlFor="reference">Référence de la transaction Wave</label>
        <input
          id="reference"
          name="reference"
          required
          minLength={3}
          maxLength={64}
          placeholder="Ex. WV-123456789"
          className="input"
        />
        {state?.message ? (
          <p className={`text-sm ${state.success ? "text-accent" : "text-danger"}`}>{state.message}</p>
        ) : null}
        <button
          type="submit"
          disabled={pending || !selectedPlan}
          className="btn-primary"
          style={{ height: 44, borderRadius: 12, fontSize: 14, width: "auto", padding: "0 20px" }}
        >
          {pending ? "Envoi…" : "J'ai payé — déclarer le paiement"}
        </button>
      </form>
    </>
  );
}
