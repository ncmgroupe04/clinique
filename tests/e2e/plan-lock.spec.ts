import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

/** Lit une clé de .env.local (le fichier porte un BOM en tête). */
function envValue(key: string): string {
  const line = readFileSync(".env.local", "utf8")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .find((l) => l.startsWith(`${key}=`));
  return line ? line.slice(key.length + 1) : "";
}

/** Change la formule d'une structure via l'API Supabase locale (service role). */
async function setPlan(structureName: string, planName: string) {
  const url = envValue("NEXT_PUBLIC_SUPABASE_URL");
  const key = envValue("SUPABASE_SERVICE_ROLE_KEY");
  const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

  const plans = await (
    await fetch(`${url}/rest/v1/subscription_plans?select=id&name=eq.${encodeURIComponent(planName)}`, { headers })
  ).json();
  const structures = await (
    await fetch(`${url}/rest/v1/structures?select=id&name=eq.${encodeURIComponent(structureName)}`, { headers })
  ).json();
  expect(plans).toHaveLength(1);
  expect(structures).toHaveLength(1);

  const res = await fetch(`${url}/rest/v1/structures?id=eq.${structures[0].id}`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ plan_id: plans[0].id }),
  });
  expect(res.ok).toBe(true);
}

/**
 * Un abonné Essentiel qui ouvre un module réservé doit voir un avis de formule
 * (avec un bouton vers l'abonnement), pas être renvoyé en silence au tableau de
 * bord. Le module apparaît verrouillé dans la navigation.
 */
test("un abonné Essentiel voit un avis de formule", async ({ page }) => {
  const structureName = `Clinique Formule ${Date.now()}`;

  await page.goto("/inscription");
  await page.fill("#structureName", structureName);
  await page.fill("#fullName", "Admin Formule");
  await page.fill("#address", "Touba");
  await page.fill("#phone", String(Date.now()).slice(-9));
  await page.fill("#email", `formule-${Date.now()}@test.sn`);
  await page.fill("#password", "Motdepasse1@");
  await page.fill("#confirmPassword", "Motdepasse1@");
  await page.click('button[type="submit"]');
  await page.waitForURL("**/tableau", { timeout: 20_000 });

  await setPlan(structureName, "Essentiel");

  await page.goto("/patients");
  await expect(page.getByText(/n'est pas disponible avec votre formule Essentiel/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Voir mon abonnement" })).toBeVisible();

  // La navigation garde le module visible, avec un cadenas.
  await page.getByRole("button", { name: "Clinique" }).click();
  const patientsItem = page.getByRole("menuitem", { name: /Patients/ });
  await expect(patientsItem).toBeVisible();
  await expect(patientsItem).toHaveAttribute("title", "Non inclus dans votre formule");

  await page.goto("/agenda");
  await expect(page.getByText(/n'est pas disponible avec votre formule Essentiel/)).toBeVisible();

  await page.goto("/examens");
  await expect(page.getByText(/n'est pas disponible avec votre formule Essentiel/)).toBeVisible();

  // Une formule supérieure débloque le module.
  await setPlan(structureName, "Standard");
  await page.goto("/patients");
  await expect(page.getByText(/n'est pas disponible avec votre formule/)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Patients", level: 1 })).toBeVisible();
});
