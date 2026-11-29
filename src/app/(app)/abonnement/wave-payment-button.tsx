"use client";

import { useActionState, useEffect } from "react";
import { startWavePayment, type WavePaymentState } from "@/app/actions/subscription-owner";

export default function WavePaymentButton() {
  const [state, action, pending] = useActionState<WavePaymentState, FormData>(
    startWavePayment,
    undefined,
  );

  // Wave exige que wave_launch_url soit ouvert par le navigateur (pas en webview).
  useEffect(() => {
    if (state?.success && state.url) window.location.href = state.url;
  }, [state]);

  return (
    <form action={action} className="w-full">
      <button
        type="submit"
        disabled={pending}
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
