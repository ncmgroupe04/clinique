"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { createClient } from "@/lib/supabase/client";

type State =
  | { step: "loading" }
  | { step: "enroll"; factorId: string; uri: string; secret: string }
  | { step: "verify"; factorId: string; enrolled: boolean }
  | { step: "error"; message: string };

export default function MfaClient({
  accessToken,
  refreshToken,
}: {
  accessToken: string | null;
  refreshToken: string | null;
}) {
  const router = useRouter();
  const [state, setState] = useState<State>({ step: "loading" });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = createClient();
        if (!accessToken || !refreshToken) {
          setState({ step: "error", message: "Connectez-vous d’abord pour activer la double authentification." });
          return;
        }
        // La session est transmise par le serveur : le client navigateur n'a
        // pas toujours accès au cookie de session (selon ses attributs).
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (sessionError) throw sessionError;

        const { data, error } = await supabase.auth.mfa.listFactors();
        if (error) throw error;
        const totp = (data?.totp ?? []).find((f) => f.status === "verified");
        if (totp) {
          if (!cancelled) setState({ step: "verify", factorId: totp.id, enrolled: true });
          return;
        }
        // Une tentative interrompue laisse un facteur "unverified" portant le
        // même nom : Supabase refuse alors un nouvel enroll. On le retire.
        for (const factor of data?.totp ?? []) {
          if (factor.status !== "verified") {
            await supabase.auth.mfa.unenroll({ factorId: factor.id });
          }
        }
        const { data: enrolled, error: enrollError } = await supabase.auth.mfa.enroll({
          factorType: "totp",
          issuer: "Ticket-Ordonnance",
          // Nom unique : Supabase refuse deux facteurs non vérifiés portant
          // le même nom, même après une tentative interrompue.
          friendlyName: `Ticket-Ordonnance ${crypto.randomUUID().slice(0, 8)}`,
        });
        if (enrollError || !enrolled) throw enrollError ?? new Error("Inscription impossible.");
        if (!cancelled) {
          setState({
            step: "enroll",
            factorId: enrolled.id,
            uri: enrolled.totp.uri,
            secret: enrolled.totp.secret,
          });
        }
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        console.error("mfa_init", detail);
        if (!cancelled) setState({ step: "error", message: "Impossible d’initialiser la double authentification." });
      }
    })();
    return () => { cancelled = true; };
  }, [accessToken, refreshToken]);

  async function verify(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(code) || busy) return;
    setBusy(true);
    try {
      const supabase = createClient();
      const factorId = state.step === "enroll" || state.step === "verify" ? state.factorId : "";
      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId });
      if (challengeError) throw challengeError;
      const { error } = await supabase.auth.mfa.verify({
        factorId,
        challengeId: challenge.id,
        code,
      });
      if (error) throw error;
      router.push("/tableau");
      router.refresh();
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      console.error("mfa_verify", detail);
      setState({ step: "error", message: "Code incorrect ou expiré. Réessayez." });
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-bg px-4 py-10">
      <div className="card w-full max-w-md space-y-5">
        <h1 className="text-2xl font-bold">Double authentification</h1>
        {state.step === "loading" && <p className="text-sm text-muted">Préparation…</p>}
        {state.step === "error" && (
          <>
            <p className="text-sm text-danger">{state.message}</p>
            <a className="btn-secondary inline-block" href="/connexion">Retour à la connexion</a>
          </>
        )}
        {state.step === "enroll" && (
          <>
            <p className="text-sm text-muted">Scannez ce QR code avec une application d’authentification, puis saisissez le code à 6 chiffres.</p>
            <div className="mx-auto w-fit rounded-xl bg-white p-3">
              <QRCodeSVG value={state.uri} size={180} />
            </div>
            <p className="break-all text-center text-xs text-muted">Clé manuelle : {state.secret}</p>
          </>
        )}
        {state.step === "verify" && (
          <p className="text-sm text-muted">Saisissez le code à 6 chiffres de votre application d’authentification.</p>
        )}
        {(state.step === "enroll" || state.step === "verify") && (
          <form onSubmit={verify} className="space-y-3">
            <input
              className="input"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              autoComplete="one-time-code"
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            />
            <button className="btn-primary w-full" disabled={busy || code.length !== 6}>
              {busy ? "Vérification…" : "Valider"}
            </button>
            <a className="btn-secondary block w-full text-center" href="/connexion">
              Retour à la page de connexion
            </a>
          </form>
        )}
      </div>
    </main>
  );
}
