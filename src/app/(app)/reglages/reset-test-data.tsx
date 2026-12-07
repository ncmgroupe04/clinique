"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  lockTestData,
  resetTestData,
  unlockTestData,
  type LockTestDataState,
  type ResetTestDataState,
} from "@/app/actions/reset-test-data";

export default function ResetTestData({
  ticketCount,
  invoiceCount,
  lockedAt,
}: {
  ticketCount: number;
  invoiceCount: number;
  lockedAt: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [lockOpen, setLockOpen] = useState(false);
  const [lockBusy, setLockBusy] = useState(false);
  const [unlockOpen, setUnlockOpen] = useState(false);
  const [unlockBusy, setUnlockBusy] = useState(false);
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

  async function handleLock() {
    if (lockBusy) return;
    setLockBusy(true);
    try {
      const state: LockTestDataState = await lockTestData();
      if (state.success) {
        setLockOpen(false);
        setNotice({ error: false, text: state.message ?? "Réinitialisation verrouillée." });
        router.refresh();
      } else {
        setNotice({ error: true, text: state.message ?? "Verrouillage impossible." });
      }
    } catch {
      setNotice({ error: true, text: "Verrouillage impossible : base indisponible." });
    } finally {
      setLockBusy(false);
    }
  }

  async function handleUnlock() {
    if (unlockBusy) return;
    setUnlockBusy(true);
    try {
      const state: LockTestDataState = await unlockTestData();
      if (state.success) {
        setUnlockOpen(false);
        setNotice({ error: false, text: state.message ?? "Réinitialisation déverrouillée." });
        router.refresh();
      } else {
        setNotice({ error: true, text: state.message ?? "Déverrouillage impossible." });
      }
    } catch {
      setNotice({ error: true, text: "Déverrouillage impossible : base indisponible." });
    } finally {
      setUnlockBusy(false);
    }
  }

  return (
    <section className="card">
      <h2 className="text-lg font-extrabold">Données de test</h2>

      {lockedAt ? (
        <>
          <p className="mt-1 text-sm text-muted">
            La réinitialisation des données de test est <b>verrouillée</b> pour cette
            structure. Les tickets et factures ne peuvent plus être effacés accidentellement.
          </p>
          <span className="mt-3 inline-block rounded-full bg-[#e8f7f1] px-3 py-1 text-sm font-bold text-accent">
            🔒 Verrouillé le {lockedAt}
          </span>
          <div className="mt-4">
            <button
              type="button"
              onClick={() => {
                setNotice(null);
                setUnlockOpen(true);
              }}
              className="btn-secondary"
              style={{ height: 44, width: "auto", padding: "0 20px", borderRadius: 12, fontSize: 14 }}
            >
              Déverrouiller la réinitialisation
            </button>
          </div>
        </>
      ) : (
        <>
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

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={total === 0}
              onClick={() => {
                setNotice(null);
                setConfirmation("");
                setOpen(true);
              }}
              className="btn-danger-solid"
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
            <button
              type="button"
              onClick={() => {
                setNotice(null);
                setLockOpen(true);
              }}
              className="btn-secondary"
              style={{ height: 44, width: "auto", padding: "0 20px", borderRadius: 12, fontSize: 14 }}
            >
              Verrouiller la réinitialisation
            </button>
          </div>

          {total === 0 && (
            <p className="mt-2 text-sm text-muted">Aucun ticket ni facture à effacer.</p>
          )}
        </>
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

      {lockOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(11, 31, 42, 0.55)" }}
          onClick={() => (lockBusy ? undefined : setLockOpen(false))}
        >
          <div className="card w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-extrabold text-ink">
              Verrouiller la réinitialisation ?
            </h3>
            <p className="mt-2 text-sm text-muted">
              Tant que le verrou est actif, la remise à zéro des tickets et factures ne sera
              plus proposée ni autorisée. Vos données actuelles ne sont pas modifiées et vous
              pourrez lever le verrou depuis cet écran.
            </p>
            <p className="mt-3 rounded-[12px] bg-[#fff7ed] p-3 text-sm font-semibold text-[#9a3412]">
              Faites-le de préférence quand les essais sont terminés.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={lockBusy}
                onClick={() => setLockOpen(false)}
                className="btn-secondary"
                style={{ height: 40, padding: "0 18px", borderRadius: 12, fontSize: 13 }}
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={lockBusy}
                onClick={() => void handleLock()}
                className="btn-danger-solid"
                style={{
                  height: 40,
                  padding: "0 18px",
                  borderRadius: 12,
                  fontSize: 13,
                  width: "auto",
                  background: lockBusy ? "#cbd5e1" : "#0b7a6b",
                  color: "#fff",
                }}
              >
                {lockBusy ? "Verrouillage…" : "Verrouiller la réinitialisation"}
              </button>
            </div>
          </div>
        </div>
      )}

      {unlockOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(11, 31, 42, 0.55)" }}
          onClick={() => (unlockBusy ? undefined : setUnlockOpen(false))}
        >
          <div className="card w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-extrabold text-ink">
              Déverrouiller la réinitialisation ?
            </h3>
            <p className="mt-2 text-sm text-muted">
              Le bouton de remise à zéro des tickets et factures redeviendra disponible pour
              cette structure. Aucune donnée n’est effacée par le déverrouillage.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={unlockBusy}
                onClick={() => setUnlockOpen(false)}
                className="btn-secondary"
                style={{ height: 40, padding: "0 18px", borderRadius: 12, fontSize: 13 }}
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={unlockBusy}
                onClick={() => void handleUnlock()}
                className="btn-danger-solid"
                style={{
                  height: 40,
                  padding: "0 18px",
                  borderRadius: 12,
                  fontSize: 13,
                  width: "auto",
                  background: unlockBusy ? "#cbd5e1" : "#0b7a6b",
                  color: "#fff",
                }}
              >
                {unlockBusy ? "Déverrouillage…" : "Déverrouiller"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
