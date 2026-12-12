import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { getCashierReport, resolveReportRange } from "@/lib/caisse-report";
import {
  CAISSE_PERIODS,
  formatCfa,
  isCaissePeriod,
  type CaissePeriod,
} from "@/lib/depenses";
import ScreenHeader from "../../screen-header";
import DatePicker from "@/components/date-picker";
import SelectField from "@/components/select-field";

const ROLE_LABELS: Record<string, string> = {
  cashier: "Caissier",
  structure_admin: "Administrateur",
};

/** Date ISO (AAAA-MM-JJ) -> JJ/MM/AAAA pour l'affichage. */
function formatDateFr(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split("-");
  return year && month && day ? `${day}/${month}/${year}` : iso;
}

export default async function CaisseParCaissierPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; from?: string; to?: string }>;
}) {
  await connection();
  const user = await requireRole("structure_admin");
  if (!user.structureId) redirect("/tableau");

  const params = await searchParams;
  const period: CaissePeriod = isCaissePeriod(params.period) ? params.period : "today";
  const from = params.from ?? null;
  const to = params.to ?? null;
  const range = resolveReportRange(period, from, to);

  const supabase = createServiceClient();
  const rows = await getCashierReport(supabase, user.structureId, range);

  const totals = rows.reduce(
    (acc, r) => ({
      encaisseTickets: acc.encaisseTickets + r.encaisseTickets,
      encaisseFactures: acc.encaisseFactures + r.encaisseFactures,
      encaisseTotal: acc.encaisseTotal + r.encaisseTotal,
      depensesTotal: acc.depensesTotal + r.depensesTotal,
      solde: acc.solde + r.solde,
      ticketsCount: acc.ticketsCount + r.ticketsCount,
    }),
    { encaisseTickets: 0, encaisseFactures: 0, encaisseTotal: 0, depensesTotal: 0, solde: 0, ticketsCount: 0 },
  );

  const exportParams = new URLSearchParams({ period });
  if (from && to) {
    exportParams.set("from", from);
    exportParams.set("to", to);
  }

  return (
    <div className="flex flex-1 flex-col gap-[26px]">
      <ScreenHeader
        title="Caisse par caissier"
        subtitle="Encaissements, dépenses et solde de chaque utilisateur de la structure."
      >
        <Link
          href={`/api/rapports/caissiers/export?${exportParams.toString()}`}
          className="btn-secondary"
          style={{ height: 40, padding: "0 14px", borderRadius: 12, fontSize: 13, width: "auto" }}
        >
          Exporter CSV
        </Link>
      </ScreenHeader>

      <form method="get" className="card flex flex-wrap items-end gap-3">
        <div>
          <label className="lbl" htmlFor="period">Période</label>
          <SelectField
            id="period"
            name="period"
            defaultValue={period}
            style={{ width: 200 }}
            options={CAISSE_PERIODS.map((p) => ({ value: p.value, label: p.label }))}
          />
        </div>
        <div>
          <label className="lbl" htmlFor="from">Du</label>
          <DatePicker id="from" name="from" defaultValue={from ?? ""} className="w-[170px]" ariaLabel="Date de début" />
        </div>
        <div>
          <label className="lbl" htmlFor="to">Au</label>
          <DatePicker id="to" name="to" defaultValue={to ?? ""} className="w-[170px]" ariaLabel="Date de fin" />
        </div>
        <button type="submit" className="btn-primary" style={{ height: 52, borderRadius: 14, padding: "0 16px" }}>
          Filtrer
        </button>
        <Link href="/rapports/caissiers" className="btn-secondary" style={{ height: 52, borderRadius: 14, padding: "0 16px" }}>
          Aujourd&apos;hui
        </Link>
        <p className="ml-auto text-xs text-muted">Du {formatDateFr(range.from)} au {formatDateFr(range.to)}</p>
      </form>

      <section className="card overflow-x-auto">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="text-xs uppercase text-muted">
            <tr className="border-b border-border">
              <th className="py-3 pr-3">Utilisateur</th>
              <th className="py-3 pr-3 text-right">Tickets</th>
              <th className="py-3 pr-3 text-right">Encaissé tickets</th>
              <th className="py-3 pr-3 text-right">Encaissé factures</th>
              <th className="py-3 pr-3 text-right">Total encaissé</th>
              <th className="py-3 pr-3 text-right">Dépenses</th>
              <th className="py-3 pr-3 text-right">Solde</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.userId} className="border-b border-border last:border-0">
                <td className="py-3 pr-3">
                  <span className="font-semibold text-ink">{r.fullName || "Sans nom"}</span>
                  <span className="block text-[11px] text-muted">{ROLE_LABELS[r.role] ?? r.role}</span>
                </td>
                <td className="py-3 pr-3 text-right">{r.ticketsCount}</td>
                <td className="py-3 pr-3 text-right">{formatCfa(r.encaisseTickets)}</td>
                <td className="py-3 pr-3 text-right">{formatCfa(r.encaisseFactures)}</td>
                <td className="py-3 pr-3 text-right font-bold">{formatCfa(r.encaisseTotal)}</td>
                <td className="py-3 pr-3 text-right">{formatCfa(r.depensesTotal)}</td>
                <td className={`py-3 pr-3 text-right font-bold ${r.solde >= 0 ? "text-accent" : "text-danger"}`}>
                  {formatCfa(r.solde)}
                </td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-muted">
                  Aucun utilisateur sur cette période.
                </td>
              </tr>
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr className="border-t-2 border-border">
                <td className="py-3 pr-3 font-bold">Total structure</td>
                <td className="py-3 pr-3 text-right font-bold">{totals.ticketsCount}</td>
                <td className="py-3 pr-3 text-right font-bold">{formatCfa(totals.encaisseTickets)}</td>
                <td className="py-3 pr-3 text-right font-bold">{formatCfa(totals.encaisseFactures)}</td>
                <td className="py-3 pr-3 text-right font-bold">{formatCfa(totals.encaisseTotal)}</td>
                <td className="py-3 pr-3 text-right font-bold">{formatCfa(totals.depensesTotal)}</td>
                <td className={`py-3 pr-3 text-right font-bold ${totals.solde >= 0 ? "text-accent" : "text-danger"}`}>
                  {formatCfa(totals.solde)}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </section>

      <p className="text-xs text-muted">
        Chaque montant est attribué à la personne qui a encaissé ou saisi la dépense.
        Les tickets indiqués sont ceux créés sur la période.
      </p>
    </div>
  );
}
