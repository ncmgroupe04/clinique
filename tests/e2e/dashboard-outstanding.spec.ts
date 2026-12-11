import { test, expect } from "@playwright/test";

/**
 * Le tableau de bord doit afficher le montant restant à recouvrer :
 * ticket de 5 000 F avec 2 000 F d'avance → 3 000 F dus.
 */
test("le tableau de bord affiche le reste à recouvrer", async ({ page }) => {
  await page.goto("/inscription");
  await page.fill("#structureName", `Clinique Recouvrement ${Date.now()}`);
  await page.fill("#fullName", "Admin Recouvrement");
  await page.fill("#address", "Touba");
  await page.fill("#phone", String(Date.now()).slice(-9));
  await page.fill("#email", `recouvrement-${Date.now()}@test.sn`);
  await page.fill("#password", "Motdepasse1@");
  await page.fill("#confirmPassword", "Motdepasse1@");
  await page.click('button[type="submit"]');
  await page.waitForURL("**/tableau", { timeout: 20_000 });

  await page.goto("/tarifs");
  await page.fill("#service-name", "Consultation");
  await page.fill("#service-price", "5000");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await page.waitForTimeout(3_000);

  await page.goto("/tickets/nouveau");
  await page.getByRole("button", { name: /Consultation/ }).click();
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.waitForURL("**/tickets/nouveau?service=*", { timeout: 15_000 });
  await page.fill("#patient_name", "Fatou Ndiaye");
  await page.fill("#advance", "2000");
  await page.click('button:has-text("Imprimer le ticket")');
  await page.waitForURL(/\/tickets\/[0-9a-f-]{36}$/, { timeout: 15_000 });

  await page.goto("/tableau");
  await expect(page.getByText("Reste à recouvrer")).toBeVisible();
  await expect(page.getByText("3 000 F CFA").first()).toBeVisible();
  await expect(page.getByText("1 document en attente")).toBeVisible();
});
