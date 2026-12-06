import { describe, expect, it } from "vitest";
import {
  aggregateCashierReport,
  resolveReportRange,
  type CashierReportDepense,
  type CashierReportPayment,
  type CashierReportProfile,
} from "@/lib/caisse-report";

const profiles: CashierReportProfile[] = [
  { id: "admin", full_name: "Awa Admin", role: "structure_admin", active: true },
  { id: "c1", full_name: "Moussa", role: "cashier", active: true },
  { id: "c2", full_name: "Fatou", role: "cashier", active: true },
];

describe("rapport caisse par caissier", () => {
  it("attribue chaque montant à son auteur et calcule le solde", () => {
    const payments: CashierReportPayment[] = [
      { amount: 10000, kind: "encaissement", ticket_id: "t1", created_by: "c1" },
      { amount: 5000, kind: "encaissement", ticket_id: null, created_by: "c1" },
      { amount: 15000, kind: "encaissement", ticket_id: "t2", created_by: "c2" },
    ];
    const depenses: CashierReportDepense[] = [
      { montant: 2000, status: "actif", created_by: "c1" },
      { montant: 9999, status: "annule", created_by: "c1" },
    ];
    const rows = aggregateCashierReport(profiles, payments, depenses, [
      { created_by: "c1" },
      { created_by: "c2" },
    ]);

    const moussa = rows.find((r) => r.userId === "c1")!;
    expect(moussa.encaisseTickets).toBe(10000);
    expect(moussa.encaisseFactures).toBe(5000);
    expect(moussa.encaisseTotal).toBe(15000);
    expect(moussa.depensesTotal).toBe(2000);
    expect(moussa.solde).toBe(13000);
    expect(moussa.ticketsCount).toBe(1);

    const fatou = rows.find((r) => r.userId === "c2")!;
    expect(fatou.encaisseTotal).toBe(15000);
    expect(fatou.solde).toBe(15000);
  });

  it("déduit les avoirs d'annulation", () => {
    const rows = aggregateCashierReport(
      profiles,
      [
        { amount: 10000, kind: "encaissement", ticket_id: "t1", created_by: "c1" },
        { amount: 10000, kind: "avoir", ticket_id: "t1", created_by: "c1" },
      ],
      [],
      [],
    );
    const moussa = rows.find((r) => r.userId === "c1")!;
    expect(moussa.encaisseTotal).toBe(0);
  });

  it("affiche les utilisateurs sans activité et les trie par montant", () => {
    const rows = aggregateCashierReport(
      profiles,
      [{ amount: 7000, kind: "encaissement", ticket_id: "t1", created_by: "c2" }],
      [],
      [],
    );
    // Tri par encaisseTotal décroissant, puis par nom (locale fr).
    // c2 a 7000, admin et c1 ont 0 ; "Awa Admin" < "Moussa" en fr.
    expect(rows.map((r) => r.userId)).toEqual(["c2", "admin", "c1"]);
    expect(rows.find((r) => r.userId === "admin")!.encaisseTotal).toBe(0);
  });

  it("utilise les dates personnalisées quand elles sont valides, sinon la période", () => {
    expect(resolveReportRange("today", "2026-01-01", "2026-01-31")).toEqual({
      from: "2026-01-01",
      to: "2026-01-31",
    });
    // Dates inversées : on remet dans l'ordre.
    expect(resolveReportRange("today", "2026-02-10", "2026-02-01")).toEqual({
      from: "2026-02-01",
      to: "2026-02-10",
    });
    // Dates invalides : on retombe sur la période standard.
    const fallback = resolveReportRange("today", "hier", "demain");
    expect(fallback.from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
