"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { resetTestData, type ResetTestDataState } from "@/app/actions/reset-test-data";

export default function ResetTestData({
  ticketCount,
  invoiceCount,
}: {
  ticketCount: number;
  invoiceCount: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);

  const canConfirm = confirmation.trim().toUpperCase() === "EFFACER";
  const total = ticketCount + invoiceCount;

  async function handleReset() {
    if (!canConfirm || busy) return;
    setBusy(true);
    const fd = new FormData();
    fd.set("confirm", confirmation);
    try {
      const state: ResetTestDataState = await resetTestData({}, fd);
      if (state.success) {
        setOpen(false);
        setConfirmation("");
        setNotice({ error: false, text: state.message ?? "Réinitialisation terminée." });
        router.refresh();
      } else {
        setNotice({ error: true, text: state.message ?? "Réinitialisation impossible." });
      }
    } catch {
      setNotice({ error: true, text: "Réinitialisation impossible : base indisponible." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <h2 className="text-lg font-extrabold">Données de test</h2>
      <p className="mt-1 text-sm text-muted">
        Efface l’historique des tickets et des factures, ainsi que les paiements associés.
        Les tarifs tickets, les tarifs soins et tous les réglages sont conservés. La
        numérotation des reçus et des factures repart à 0001.
      </p>

      <div className="mt-3 flex flex-wrap gap-2 text-sm">
        <span className="rounded-full bg-[#eef2f6] px-3 py-1 font-semibold text-ink">
          {ticketCount} ticket{ticketCount > 1 ? "s" : ""}
        </span>
        <span className="rounded-full bg-[#eef2f6] px-3 py-1 font-semibold text-ink">
          {invoiceCount} facture{invoiceCount > 1 ? "s" : ""}
        </span>
      </div>

      <button
        type="button"
        disabled={total === 0}
        onClick={() => {
          setNotice(null);
          setConfirmation("");
          setOpen(true);
        }}
        className="btn-danger-solid mt-4"
        style={{
          height: 44,
          width: "auto",
          padding: "0 20px",
          borderRadius: 12,
          fontSize: 14,
          background: total === 0 ? "#cbd5e1" : "#dc2626",
          color: "#fff",
        }}
      >
        Réinitialiser les données de test
      </button>

      {total === 0 && (
        <p className="mt-2 text-sm text-muted">Aucun ticket ni facture à effacer.</p>
      )}

      {notice && (
        <p className={`mt-3 text-sm ${notice.error ? "text-danger" : "text-accent"}`}>
          {notice.text}
        </p>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(11, 31, 42, 0.55)" }}
          onClick={() => (busy ? undefined : setOpen(false))}
        >
          <div className="card w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-extrabold text-ink">
              Effacer l’historique des tickets et factures ?
            </h3>
            <p className="mt-2 text-sm text-muted">
              Action définitive : {ticketCount} ticket{ticketCount > 1 ? "s" : ""},{" "}
              {invoiceCount} facture{invoiceCount > 1 ? "s" : ""} et leurs paiements seront
              supprimés. Les tarifs et réglages ne sont pas touchés.
            </p>
            <label className="lbl mt-4 block" htmlFor="reset-confirm">
              Tapez EFFACER pour confirmer
            </label>
            <input
              id="reset-confirm"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              autoFocus
              autoComplete="off"
              className="in"
              placeholder="EFFACER"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setOpen(false)}
                className="btn-secondary"
                style={{ height: 40, padding: "0 18px", borderRadius: 12, fontSize: 13 }}
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={!canConfirm || busy}
                onClick={() => void handleReset()}
                className="btn-danger-solid"
                style={{
                  height: 40,
                  padding: "0 18px",
                  borderRadius: 12,
                  fontSize: 13,
                  width: "auto",
                  background: !canConfirm || busy ? "#cbd5e1" : "#dc2626",
                  color: "#fff",
                }}
              >
                {busy ? "Suppression…" : "Effacer définitivement"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
