"use client";

import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    void fetch("/api/system-error", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: error.message, digest: error.digest }) }).catch(() => undefined);
  }, [error]);
  return (
    <html lang="fr"><body><div style={{ padding: 40, textAlign: "center" }}><h1>Erreur plateforme</h1><p>Réessayez ou contactez le support.</p><button type="button" onClick={() => reset()}>Réessayer</button></div></body></html>
  );
}
