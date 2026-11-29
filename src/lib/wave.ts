import "server-only";

import { createHmac, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { z } from "zod";

const CHECKOUT_URL = "https://api.wave.com/v1/checkout/sessions";

/** Tant que les clés ne sont pas renseignées, le parcours manuel reste actif. */
export function waveApiConfigured(): boolean {
  return Boolean(process.env.WAVE_API_KEY && process.env.WAVE_WEBHOOK_SECRET);
}

/** Référence courte, unique et liée à la structure (255 caractères max côté Wave). */
export function newWaveClientReference(structureId: string): string {
  return `${structureId.replace(/-/g, "").slice(0, 12)}-${Date.now()}-${randomBytes(4).toString("hex")}`;
}

export async function siteUrl(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "");
  if (configured && /^https:\/\/[A-Za-z0-9.-]+/i.test(configured)) return configured;
  const list = await headers();
  const host = list.get("host") ?? "";
  const proto = list.get("x-forwarded-proto") ?? "https";
  if (!/^[A-Za-z0-9.-]+(?::\d+)?$/.test(host)) {
    throw new Error("URL du site indisponible pour Wave.");
  }
  return `${proto === "http" ? "http" : "https"}://${host}`;
}

type CheckoutInput = {
  amount: number;
  clientReference: string;
  successUrl: string;
  errorUrl: string;
};

/**
 * Crée une session Checkout Wave. La clé API et les secrets restent côté serveur.
 * Aucune réponse n'est renvoyée au navigateur avant vérification par webhook.
 */
export async function createWaveCheckout(input: CheckoutInput): Promise<{
  id: string;
  wave_launch_url: string;
}> {
  const apiKey = process.env.WAVE_API_KEY;
  if (!apiKey) throw new Error("Clé API Wave non configurée.");

  const body = JSON.stringify({
    amount: String(input.amount),
    currency: "XOF",
    client_reference: input.clientReference,
    success_url: input.successUrl,
    error_url: input.errorUrl,
  });

  const headersObject: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
    "Idempotency-Key": input.clientReference,
  };

  // Signature facultative : seulement si la clé Wave a été créée avec signature.
  const signingSecret = process.env.WAVE_SIGNING_SECRET;
  if (signingSecret) {
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = createHmac("sha256", signingSecret)
      .update(timestamp + body)
      .digest("hex");
    headersObject["Wave-Signature"] = `t=${timestamp},v1=${signature}`;
  }

  const response = await fetch(CHECKOUT_URL, {
    method: "POST",
    headers: headersObject,
    body,
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    // Ne jamais journaliser le corps : il peut contenir des détails du compte.
    throw new Error(`Wave a refusé la session de paiement (${response.status}).`);
  }

  const parsed = z
    .object({ id: z.string().min(1), wave_launch_url: z.string().url() })
    .safeParse(await response.json());
  if (!parsed.success) throw new Error("Réponse Wave invalide.");
  return parsed.data;
}
