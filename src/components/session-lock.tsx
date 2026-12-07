"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { unlockSession } from "@/app/actions/auth";
import { setMyLockTimeout } from "@/app/actions/platform";
import { LOCK_CHOICES } from "@/lib/lock-options";

const LockContext = createContext<() => void>(() => {});

export function useSessionLock() {
  return useContext(LockContext);
}

export function LockControls({ initialMinutes }: { initialMinutes: number }) {
  const lock = useSessionLock();
  const router = useRouter();
  const [minutes, setMinutes] = useState(initialMinutes);
  const [pending, startTransition] = useTransition();

  function change(e: React.ChangeEvent<HTMLSelectElement>) {
    const value = Number(e.target.value);
    setMinutes(value);
    startTransition(async () => {
      await setMyLockTimeout(value);
      router.refresh();
    });
  }

  return (
    <div className="flex items-center gap-2">
      <select
        value={minutes}
        onChange={change}
        disabled={pending}
        aria-label="Délai avant verrouillage automatique"
        title="Délai avant verrouillage automatique"
        className="btn-secondary lock-select"
        style={{ height: 48, borderRadius: 14, fontSize: 13, width: "auto" }}
      >
        {LOCK_CHOICES.map((m) => (
          <option key={m} value={m}>
            {m < 60 ? `${m} min` : `${m / 60} h`}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={lock}
        className="btn-secondary"
        style={{ height: 48, padding: "0 16px", borderRadius: 14, fontSize: 13, width: "auto", display: "inline-flex", alignItems: "center", gap: 8 }}
        aria-label="Verrouiller la session"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" />
        </svg>
        Verrouiller
      </button>
    </div>
  );
}

export default function SessionLockProvider({
  children,
  timeoutMinutes,
  hasMfa,
  enabled,
}: {
  children: React.ReactNode;
  timeoutMinutes: number;
  hasMfa: boolean;
  enabled: boolean;
}) {
  const router = useRouter();
  const [locked, setLocked] = useState(false);
  const [mode, setMode] = useState<"code" | "password">(hasMfa ? "code" : "password");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [unlockMessage, setUnlockMessage] = useState<string | null>(null);
  const [unlockPending, startUnlockTransition] = useTransition();

  const lock = useCallback(() => {
    if (!enabled) return;
    if (timer.current) clearTimeout(timer.current);
    setLocked(true);
  }, [enabled]);

  function submitUnlock(formData: FormData) {
    startUnlockTransition(async () => {
      const result = await unlockSession(undefined, formData);
      if (result?.success) {
        setUnlockMessage(null);
        setLocked(false);
        router.refresh();
      } else {
        setUnlockMessage(result?.message ?? null);
      }
    });
  }

  useEffect(() => {
    if (!enabled || locked) return;
    const reset = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(lock, timeoutMinutes * 60_000);
    };
    const events = ["mousemove", "keydown", "click", "scroll", "touchstart"] as const;
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    document.addEventListener("visibilitychange", reset);
    reset();
    return () => {
      if (timer.current) clearTimeout(timer.current);
      events.forEach((e) => window.removeEventListener(e, reset));
      document.removeEventListener("visibilitychange", reset);
    };
  }, [enabled, locked, timeoutMinutes, lock]);

  return (
    <LockContext.Provider value={lock}>
      {children}
      {enabled && locked && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-ink px-4">
          <div className="card w-full max-w-md space-y-5">
            <h1 className="text-2xl font-bold">Session verrouillée</h1>
            <p className="text-sm text-muted">
              Reprenez avec votre mot de passe. La session se verrouille automatiquement après{" "}
              {timeoutMinutes} minutes sans activité.
            </p>
            {hasMfa && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setMode("code")}
                  className={mode === "code" ? "btn-primary flex-1" : "btn-secondary flex-1"}
                >
                  Code à 6 chiffres
                </button>
                <button
                  type="button"
                  onClick={() => setMode("password")}
                  className={mode === "password" ? "btn-primary flex-1" : "btn-secondary flex-1"}
                >
                  Mot de passe
                </button>
              </div>
            )}
            <form action={submitUnlock} className="space-y-3">
              <input type="hidden" name="mode" value={mode} />
              {mode === "code" ? (
                <input
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  autoFocus
                  name="code"
                  placeholder="000000"
                  className="input w-full"
                />
              ) : (
                <input
                  type="password"
                  name="password"
                  autoFocus
                  autoComplete="current-password"
                  placeholder="Votre mot de passe"
                  className="input w-full"
                />
              )}
              <button className="btn-primary w-full" disabled={unlockPending}>
                {unlockPending ? "Vérification…" : "Reprendre la session"}
              </button>
              {unlockMessage && <p className="text-sm text-danger">{unlockMessage}</p>}
            </form>
            <a className="btn-secondary block w-full text-center" href="/connexion">
              Retour à la page de connexion
            </a>
          </div>
        </div>
      )}
    </LockContext.Provider>
  );
}
