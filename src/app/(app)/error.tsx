"use client";

import { useEffect } from "react";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    void fetch("/api/system-error", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: error.message, digest: error.digest, route: typeof window === "undefined" ? "" : window.location.pathname }),
    }).catch(() => undefined);
  }, [error]);

  return (
    <div className="card mx-auto max-w-xl space-y-3 py-12 text-center">
      <h2 className="text-2xl font-extrabold">Une erreur est survenue</h2>
      <p className="text-sm text-muted">Réessayez. Si le problème persiste, contactez le support.</p>
      <button type="button" onClick={() => reset()} className="btn-primary" style={{ width: "auto" }}>Réessayer</button>
    </div>
  );
}
