import { test, expect } from "@playwright/test";

test("inscription d'une structure puis connexion", async ({ page }) => {
  const email = `e2e-${Date.now()}@test.sn`;
  const runId = String(Date.now()).slice(-9);
  await page.goto("/inscription");
  await page.fill("#structureName", `Clinique E2E ${Date.now()}`);
  await page.fill("#fullName", "Admin E2E");
  await page.fill("#address", "Touba");
  await page.fill("#phone", runId);
  await page.fill("#email", email);
  await page.fill("#password", "Motdepasse1@");
  await page.fill("#confirmPassword", "Motdepasse1@");
  await page.click('button[type="submit"]');
  await page.waitForURL("**/tableau", { timeout: 15_000 });
  await expect(page.getByText("structure_admin")).toBeVisible();

  // logout + login
  await page.getByRole("button", { name: "Déconnexion" }).first().click();
  await page.getByRole("button", { name: "Confirmer la déconnexion" }).click();
  await page.waitForURL("**/connexion");
  await page.fill("#email", email);
  await page.fill("#password", "Motdepasse1@");
  await page.click('button[type="submit"]');
  await page.waitForURL("**/tableau", { timeout: 15_000 });
});