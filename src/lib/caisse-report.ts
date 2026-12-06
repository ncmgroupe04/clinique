import type { SupabaseClient } from "@supabase/supabase-js";
import { periodRange, type CaissePeriod } from "@/lib/depenses";

export type CashierReportProfile = {
  id: string;
  full_name: string | null;
  role: string;
  active: boolean;
};

export type CashierReportPayment = {
  amount: number | null;
  kind: string | null;
  ticket_id: string | null;
  created_by: string;
};

export type CashierReportDepense = {
  montant: number | null;
  status: string;
  created_by: string;
};

export type CashierReportRow = {
  userId: string;
  fullName: string | null;
  role: string;
  encaisseTickets: number;
  encaisseFactures: number;
  encaisseTotal: number;
  depensesTotal: number;
  solde: number;
  ticketsCount: number;
};

/**
 * Regroupe encaissements, dépenses et tickets par auteur. Fonction pure pour
 * être testable sans base : les montants viennent déjà de la base, on ne fait
 * qu'additionner (les avoirs d'annulation sont négatifs).
 */
export function aggregateCashierReport(
  profiles: CashierReportProfile[],
  payments: CashierReportPayment[],
  depenses: CashierReportDepense[],
  tickets: { created_by: string }[],
): CashierReportRow[] {
  const rows = new Map<string, CashierReportRow>();

  const ensure = (userId: string, fullName: string | null, role: string) => {
    let row = rows.get(userId);
    if (!row) {
      row = {
        userId,
        fullName,
        role,
        encaisseTickets: 0,
        encaisseFactures: 0,
        encaisseTotal: 0,
        depensesTotal: 0,
        solde: 0,
        ticketsCount: 0,
      };
      rows.set(userId, row);
    }
    return row;
  };

  // On affiche tous les caissiers et admins de la structure, même sans activité.
  for (const p of profiles) {
    if (p.role === "cashier" || p.role === "structure_admin") {
      ensure(p.id, p.full_name, p.role);
    }
  }
  const names = new Map(profiles.map((p) => [p.id, p]));

  for (const p of payments) {
    const profile = names.get(p.created_by);
    const row = ensure(p.created_by, profile?.full_name ?? null, profile?.role ?? "—");
    const signed = (p.kind === "avoir" ? -1 : 1) * (p.amount ?? 0);
    if (p.ticket_id) row.encaisseTickets += signed;
    else row.encaisseFactures += signed;
  }

  for (const d of depenses) {
    if (d.status !== "actif") continue;
    const profile = names.get(d.created_by);
    const row = ensure(d.created_by, profile?.full_name ?? null, profile?.role ?? "—");
    row.depensesTotal += d.montant ?? 0;
  }

  for (const t of tickets) {
    const profile = names.get(t.created_by);
    const row = ensure(t.created_by, profile?.full_name ?? null, profile?.role ?? "—");
    row.ticketsCount += 1;
  }

  for (const row of rows.values()) {
    row.encaisseTotal = row.encaisseTickets + row.encaisseFactures;
    row.solde = row.encaisseTotal - row.depensesTotal;
  }

  return [...rows.values()].sort((a, b) => {
    if (b.encaisseTotal !== a.encaisseTotal) return b.encaisseTotal - a.encaisseTotal;
    if (b.depensesTotal !== a.depensesTotal) return b.depensesTotal - a.depensesTotal;
    return (a.fullName ?? "").localeCompare(b.fullName ?? "", "fr");
  });
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Bornes du rapport : dates personnalisées si valides, sinon période standard. */
export function resolveReportRange(
  period: CaissePeriod,
  from: string | null,
  to: string | null,
): { from: string; to: string } {
  if (from && to && DATE_RE.test(from) && DATE_RE.test(to)) {
    return from <= to ? { from, to } : { from: to, to: from };
  }
  return periodRange(period);
}

/** Charge et agrège les données du rapport « Caisse par caissier ». */
export async function getCashierReport(
  supabase: SupabaseClient,
  structureId: string,
  range: { from: string; to: string },
): Promise<CashierReportRow[]> {
  const fromTs = `${range.from}T00:00:00`;
  const toTs = `${range.to}T23:59:59`;

  const [profilesRes, paymentsRes, depensesRes, ticketsRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, role, active")
      .eq("structure_id", structureId),
    supabase
      .from("payments")
      .select("amount, kind, ticket_id, created_by")
      .eq("structure_id", structureId)
      .gte("paid_at", fromTs)
      .lte("paid_at", toTs),
    supabase
      .from("depenses")
      .select("montant, status, created_by")
      .eq("structure_id", structureId)
      .gte("date", range.from)
      .lte("date", range.to),
    supabase
      .from("tickets")
      .select("created_by")
      .eq("structure_id", structureId)
      .gte("created_at", fromTs)
      .lte("created_at", toTs),
  ]);

  return aggregateCashierReport(
    (profilesRes.data ?? []) as CashierReportProfile[],
    (paymentsRes.data ?? []) as CashierReportPayment[],
    (depensesRes.data ?? []) as CashierReportDepense[],
    (ticketsRes.data ?? []) as { created_by: string }[],
  );
}
