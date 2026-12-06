import { describe, expect, it } from "vitest";
import { filterCashierItems } from "@/lib/cashier-access";

const items = [
  { href: "/patients", label: "Patients" },
  { href: "/agenda", label: "Agenda" },
  { href: "/support", label: "Assistance" },
  { href: "/abonnement", label: "Abonnement" },
  { href: "/soins", label: "Tarifs soins" },
  { href: "/tarifs", label: "Tarifs tickets" },
  { href: "/caisse", label: "Caisse du jour" },
];

describe("modules caissier désactivés", () => {
  it("retire Patients, Agenda, Assistance, Abonnement et Tarifs du caissier", () => {
    expect(filterCashierItems("cashier", items).map((item) => item.href)).toEqual(["/caisse"]);
  });

  it("ne retire rien pour les autres rôles", () => {
    expect(filterCashierItems("structure_admin", items)).toEqual(items);
    expect(filterCashierItems("docteur", items)).toEqual(items);
    expect(filterCashierItems("platform_admin", items)).toEqual(items);
  });

  it("affiche Tarifs soins et Tarifs tickets séparément pour le caissier", () => {
    expect(filterCashierItems("cashier", items, { soins: true, tickets: false }).map((item) => item.href)).toContain("/soins");
    expect(filterCashierItems("cashier", items, { soins: true, tickets: false }).map((item) => item.href)).not.toContain("/tarifs");
    expect(filterCashierItems("cashier", items, { soins: false, tickets: true }).map((item) => item.href)).toContain("/tarifs");
    expect(filterCashierItems("cashier", items, { soins: false, tickets: true }).map((item) => item.href)).not.toContain("/soins");
    expect(filterCashierItems("cashier", items, { soins: true, tickets: true }).map((item) => item.href)).toEqual(
      expect.arrayContaining(["/soins", "/tarifs"]),
    );
  });
});
