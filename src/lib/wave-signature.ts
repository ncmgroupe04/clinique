import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/**
 * Vérification des webhooks Wave (HMAC-SHA256 sur `t + corps brut`).
 * Ce module est pur et ne contient aucun secret : il est partagé avec les tests.
 */
export function verifyWaveSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  webhookSecret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): boolean {
  if (!signatureHeader || !webhookSecret) return false;

  let timestamp: string | undefined;
  const signatures: string[] = [];
  for (const part of signatureHeader.split(",")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (key === "t" && timestamp === undefined) timestamp = value;
    // Plusieurs signatures v1 peuvent être présentes pendant une rotation de secret.
    if (key === "v1" && value) signatures.push(value);
  }

  if (!timestamp || !/^\d+$/.test(timestamp)) return false;
  const sentAt = Number(timestamp);
  if (!Number.isSafeInteger(sentAt) || Math.abs(nowSeconds - sentAt) > 300) return false;
  if (signatures.length === 0) return false;

  // Le corps doit être utilisé tel quel : jamais JSON.parse puis stringify.
  const expected = createHmac("sha256", webhookSecret)
    .update(timestamp + rawBody)
    .digest("hex");
  const expectedBytes = Buffer.from(expected, "utf8");

  return signatures.some((signature) => {
    if (!/^[0-9a-f]{64}$/i.test(signature)) return false;
    const received = Buffer.from(signature.toLowerCase(), "utf8");
    return received.length === expectedBytes.length && timingSafeEqual(received, expectedBytes);
  });
}

const waveEventSchema = z.object({
  id: z.string().min(1).max(100),
  type: z.string().min(1).max(100),
  data: z.object({
    id: z.string().min(1).max(40),
    amount: z.string().regex(/^\d+$/).optional(),
    currency: z.string().length(3).optional(),
    payment_status: z.string().max(40).optional(),
    checkout_status: z.string().max(40).optional(),
    client_reference: z.string().max(255).nullable().optional(),
    transaction_id: z.string().max(40).nullable().optional(),
  }),
});

export type WaveEvent = z.infer<typeof waveEventSchema>;

/** Retourne null pour tout corps mal formé : le webhook est alors ignoré. */
export function parseWaveEvent(rawBody: string): WaveEvent | null {
  try {
    const result = waveEventSchema.safeParse(JSON.parse(rawBody));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
