import { test, expect } from "@playwright/test";

/**
 * Vérifie que le bouton « Dicter » des ordonnances est bien branché : le texte
 * reconnu doit créer une ligne avec le médicament et sa posologie.
 * Le moteur vocal du navigateur est remplacé par un faux, pour ne pas dépendre
 * d'un vrai microphone.
 */
test("dictée d'un médicament dans l'ordonnance", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await page.addInitScript(() => {
    class FakeRecognition {
      lang = "";
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onresult: ((event: unknown) => void) | null = null;
      onerror: ((event: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      private emitted = false;
      start() {
        if (this.emitted) return;
        this.emitted = true;
        const result = { isFinal: true, length: 1, 0: { transcript: "Paracétamol 500 un comprimé trois fois par jour pendant cinq jours" } };
        const results = Object.assign([result], { length: 1 });
        window.setTimeout(() => this.onresult?.({ resultIndex: 0, results }), 0);
      }
      stop() {
        this.onend?.();
      }
      abort() {
        this.onend?.();
      }
    }
    (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition = FakeRecognition;
    (window as unknown as { webkitSpeechRecognition: unknown }).webkitSpeechRecognition = FakeRecognition;
  });

  await page.goto("/inscription");
  await page.fill("#structureName", `Clinique Dictée ${Date.now()}`);
  await page.fill("#fullName", "Admin Dictée");
  await page.fill("#address", "Touba");
  await page.fill("#phone", String(Date.now()).slice(-9));
  await page.fill("#email", `dictee-${Date.now()}@test.sn`);
  await page.fill("#password", "Motdepasse1@");
  await page.fill("#confirmPassword", "Motdepasse1@");
  await page.click('button[type="submit"]');
  await page.waitForURL("**/tableau", { timeout: 20_000 });

  await page.goto("/ordonnances");
  const button = page.getByRole("button", { name: "Dicter" });
  await expect(button).toBeVisible();
  await button.click();

  await expect(page.getByText("Paracétamol", { exact: false }).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('select[aria-label="Posologie ligne 1"]')).toHaveValue("1×3/jour");
  await expect(page.locator('select[aria-label="Durée ligne 1"]')).toHaveValue("5 jours");

  // La ligne dictée doit rester modifiable : nom, posologie, durée, quantité.
  const name = page.locator('input[aria-label="Médicament ligne 1"]');
  await expect(name).toHaveValue("Paracétamol 500");
  await name.fill("Paracétamol 1 g");
  await page.locator('select[aria-label="Posologie ligne 1"]').selectOption("1×2/jour");
  await page.locator('select[aria-label="Durée ligne 1"]').selectOption("7 jours");
  await page.locator('input[aria-label="Quantité ligne 1"]').fill("20");

  await expect(name).toHaveValue("Paracétamol 1 g");
  await expect(page.locator('select[aria-label="Posologie ligne 1"]')).toHaveValue("1×2/jour");
  await expect(page.locator('select[aria-label="Durée ligne 1"]')).toHaveValue("7 jours");
  await expect(page.locator('input[aria-label="Quantité ligne 1"]')).toHaveValue("20");

  expect(errors).toEqual([]);
});
