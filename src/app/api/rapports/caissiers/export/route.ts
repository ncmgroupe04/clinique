import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { getCashierReport, resolveReportRange } from "@/lib/caisse-report";
import { isCaissePeriod, type CaissePeriod } from "@/lib/depenses";
import { toCsv } from "@/lib/platform";

const ROLE_LABELS: Record<string, string> = {
  cashier: "Caissier",
  structure_admin: "Administrateur",
};

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.suspended || user.role !== "structure_admin" || !user.structureId) {
    return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
  }

  const url = new URL(request.url);
  const periodParam = url.searchParams.get("period");
  const period: CaissePeriod = isCaissePeriod(periodParam) ? periodParam : "today";
  const range = resolveReportRange(
    period,
    url.searchParams.get("from"),
    url.searchParams.get("to"),
  );

  const supabase = createServiceClient();
  const rows = await getCashierReport(supabase, user.structureId, range);

  const csv = toCsv(
    ["Utilisateur", "Rôle", "Tickets créés", "Encaissé tickets", "Encaissé factures", "Total encaissé", "Dépenses", "Solde", "Du", "Au"],
    rows.map((r) => [
      r.fullName ?? "Sans nom",
      ROLE_LABELS[r.role] ?? r.role,
      r.ticketsCount,
      r.encaisseTickets,
      r.encaisseFactures,
      r.encaisseTotal,
      r.depensesTotal,
      r.solde,
      range.from,
      range.to,
    ]),
  );

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="caisse-par-caissier-${range.from}-${range.to}.csv"`,
    },
  });
}
