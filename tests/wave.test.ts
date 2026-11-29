import { describe, expect, it } from "vitest";
import { parseWaveEvent, verifyWaveSignature } from "../src/lib/wave-signature";

// Exemple officiel de la documentation Wave (webhook signé).
const SECRET = "wave_sn_WHS_xz4m6g8rjs9bshxy05xj4khcvjv7j3hcp4fbpvv6met0zdrjvezg";
const TIMESTAMP = "1667920421";
const BODY =
  '{"id": "AE_ijzo7oGgrlM7", "type": "checkout.session.completed", "data": {"id": "cos-1b01sghpg100j", "amount": "100", "checkout_status": "complete", "client_reference": null, "currency": "XOF", "error_url": "https://example.com/error", "last_payment_error": null, "business_name": "Annas Apiaries", "payment_status": "succeeded", "success_url": "https://example.com/success", "wave_launch_url": "https://pay.wave.com/c/cos-1b01sghpg100j?a=100&c=XOF&m=Annas%20Apiaries", "when_completed": "2022-11-08T15:05:45Z", "when_created": "2022-11-08T15:05:32Z", "when_expires": "2022-11-09T15:05:32Z", "transaction_id": "TCN4Y4ZC3FM"}}';
const SIGNATURE =
  "t=1667920421,v1=53c971695230e9c51b1030d673eee76e70bbcdf8a7c5b8c1d44e0b8b1329647b";

describe("vérification des webhooks Wave", () => {
  it("accepte l'exemple officiel signé", () => {
    expect(verifyWaveSignature(BODY, SIGNATURE, SECRET, Number(TIMESTAMP))).toBe(true);
  });

  it("rejette une signature calculée sur un corps resérialisé", () => {
    const reformatted = JSON.stringify(JSON.parse(BODY));
    expect(verifyWaveSignature(reformatted, SIGNATURE, SECRET, Number(TIMESTAMP))).toBe(false);
  });

  it("rejette un corps modifié", () => {
    expect(
      verifyWaveSignature(BODY.replace('"amount": "100"', '"amount": "999999"'), SIGNATURE, SECRET, Number(TIMESTAMP)),
    ).toBe(false);
  });

  it("rejette un événement rejoué hors de la fenêtre de 5 minutes", () => {
    expect(verifyWaveSignature(BODY, SIGNATURE, SECRET, Number(TIMESTAMP) + 301)).toBe(false);
  });

  it("accepte plusieurs signatures v1 (rotation de secret)", () => {
    const rotated = `${SIGNATURE},v1=0000000000000000000000000000000000000000000000000000000000000000`;
    expect(verifyWaveSignature(BODY, rotated, SECRET, Number(TIMESTAMP))).toBe(true);
  });

  it("rejette les en-têtes absents ou mal formés", () => {
    expect(verifyWaveSignature(BODY, null, SECRET, Number(TIMESTAMP))).toBe(false);
    expect(verifyWaveSignature(BODY, "v1=abc", SECRET, Number(TIMESTAMP))).toBe(false);
    expect(verifyWaveSignature(BODY, SIGNATURE, "", Number(TIMESTAMP))).toBe(false);
  });
});

describe("analyse des événements Wave", () => {
  it("lit un événement checkout.session.completed", () => {
    const event = parseWaveEvent(BODY);
    expect(event?.type).toBe("checkout.session.completed");
    expect(event?.data.amount).toBe("100");
    expect(event?.data.currency).toBe("XOF");
  });

  it("ignore un corps invalide ou un montant non numérique", () => {
    expect(parseWaveEvent("{")).toBeNull();
    expect(parseWaveEvent(BODY.replace('"amount": "100"', '"amount": "1 000"'))).toBeNull();
  });
});
