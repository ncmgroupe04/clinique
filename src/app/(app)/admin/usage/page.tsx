import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import ScreenHeader from "../../screen-header";
import { PLAN_FEATURES } from "@/lib/plan-features";

function validPeriod(value: string | undefined): string {
  return value && /^\d{4}-\d{2}$/.test(value) ? value : new Date().toISOString().slice(0, 7);
}

function periodBounds(period: string) {
  const [year, month] = period.split("-").map(Number);
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 1));
  return { start: start.toISOString(), end: end.toISOString() };
}

export default async function AdminUsagePage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  await connection();
  const user = await requireUser();
  if (user.role !== "platform_admin") redirect("/tableau");

  const period = validPeriod((await searchParams).period);
  const { start, end } = periodBounds(period);
  const supabase = createServiceClient();

  const [{ data: structures }, { data: plans }, { data: profiles }, { data: invoices }, { data: tickets }, { data: prescriptions }] =
    await Promise.all([
      supabase.from("structures").select("id, name, active, suspended, plan_id, created_at, last_activity_at").order("name"),
      supabase.from("subscription_plans").select("id, name, max_cashiers, max_docteurs, max_documents_per_month, features, is_unlimited"),
      supabase.from("profiles").select("structure_id, role, active"),
      supabase.from("invoices").select("structure_id").gte("created_at", start).lt("created_at", end).eq("status", "actif"),
      supabase.from("tickets").select("structure_id").gte("created_at", start).lt("created_at", end).eq("status", "actif"),
      supabase.from("prescriptions").select("structure_id").gte("created_at", start).lt("created_at", end).eq("status", "actif").limit(5000),
    ]);

  const planMap = new Map((plans ?? []).map((p) => [p.id as string, p]));

  const docs = new Map<string, number>();
  const invoiceCounts = new Map<string, number>();
  const ticketCounts = new Map<string, number>();
  const prescriptionCounts = new Map<string, number>();
  const cashierCounts = new Map<string, number>();
  const doctorCounts = new Map<string, number>();

  for (const i of invoices ?? []) {
    const id = i.structure_id as string;
    invoiceCounts.set(id, (invoiceCounts.get(id) ?? 0) + 1);
    docs.set(id, (docs.get(id) ?? 0) + 1);
  }
  for (const t of tickets ?? []) {
    const id = t.structure_id as string;
    ticketCounts.set(id, (ticketCounts.get(id) ?? 0) + 1);
    docs.set(id, (docs.get(id) ?? 0) + 1);
  }
  for (const p of prescriptions ?? []) {
    const id = p.structure_id as string;
    prescriptionCounts.set(id, (prescriptionCounts.get(id) ?? 0) + 1);
  }
  for (const p of profiles ?? []) {
    if (!p.active || !p.structure_id) continue;
    const id = p.structure_id as string;
    if (p.role === "cashier") cashierCounts.set(id, (cashierCounts.get(id) ?? 0) + 1);
    if (p.role === "docteur") doctorCounts.set(id, (doctorCounts.get(id) ?? 0) + 1);
  }

  const rows = (structures ?? []).map((s) => {
    const id = s.id as string;
    const plan = s.plan_id ? planMap.get(s.plan_id as string) : null;
    const used = docs.get(id) ?? 0;
    const maxDocs = plan?.max_documents_per_month ?? null;
    const maxCashiers = plan?.max_cashiers ?? null;
    const maxDocteurs = plan?.max_docteurs ?? null;
    const isUnlimited = Boolean(plan?.is_unlimited);
    const features = Array.isArray(plan?.features) ? (plan.features as string[]) : [];
    return {
      id,
      name: s.name as string,
      active: Boolean(s.active) && !Boolean(s.suspended),
      used,
      maxDocs,
      isUnlimited,
      remaining: maxDocs === null || isUnlimited ? null : Math.max(0, maxDocs - used),
      overQuota: maxDocs !== null && !isUnlimited ? used >= maxDocs : false,
      pct: maxDocs && !isUnlimited ? Math.round((used / maxDocs) * 100) : null,
      invoices: invoiceCounts.get(id) ?? 0,
      tickets: ticketCounts.get(id) ?? 0,
      prescriptions: prescriptionCounts.get(id) ?? 0,
      cashiers: cashierCounts.get(id) ?? 0,
      maxCashiers: isUnlimited ? null : maxCashiers,
      docteurs: doctorCounts.get(id) ?? 0,
      maxDocteurs: isUnlimited ? null : maxDocteurs,
      features,
      plan: (plan?.name as string | undefined) ?? "Aucune formule",
    };
  }).sort((a, b) => Number(b.overQuota) - Number(a.overQuota) || b.used - a.used);

  const totalUsed = rows.reduce((sum, r) => sum + r.used, 0);
  const overQuota = rows.filter((r) => r.overQuota).length;
  const inactive = rows.filter((r) => !r.active).length;

  return (
    <div className="flex flex-1 flex-col gap-[26px]">
      <ScreenHeader title="Usage & quotas" subtitle="Consommation réelle vs formule, documents, utilisateurs, fonctionnalités, inactivité." />
      <form className="card flex flex-wrap items-end gap-2" method="get">
        <div>
          <label className="lbl" htmlFor="period">Période</label>
          <input id="period" name="period" type="month" defaultValue={period} className="input" style={{ width: 190 }} />
        </div>
        <button
          type="submit"
          className="usage-period-submit"
          aria-label="Afficher la période sélectionnée"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            minHeight: 46,
            minWidth: 132,
            padding: "0 18px",
            borderRadius: 14,
            border: "1px solid rgba(11, 122, 107, 0.18)",
            background: "linear-gradient(135deg, #0b7a6b 0%, #11917d 55%, #14a38d 100%)",
            color: "#fff",
            fontFamily: '"Plus Jakarta Sans", Inter, sans-serif',
            fontSize: 13,
            fontWeight: 800,
            letterSpacing: "0.01em",
            boxShadow: "0 10px 22px rgba(11, 122, 107, 0.24)",
            cursor: "pointer",
          }}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="4" width="18" height="17" rx="3" />
            <path d="M8 2v4M16 2v4M3 10h18M9 15l2 2 4-4" />
          </svg>
          <span>Afficher</span>
          <span className="usage-period-submit-arrow" aria-hidden="true">→</span>
        </button>
      </form>
      <div className="card grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: "Documents", value: String(totalUsed) },
          { label: "Structures en quota", value: String(overQuota) },
          { label: "Structures inactives", value: String(inactive) },
          { label: "Structures", value: String(rows.length) },
        ].map((k) => <div key={k.label} className="text-center"><p className="text-xs font-bold text-muted">{k.label}</p><p className="mt-1 text-xl font-extrabold">{k.value}</p></div>)}
      </div>
      <section className="card overflow-x-auto">
        <table className="w-full min-w-[1200px] text-sm">
          <thead className="text-xs uppercase text-muted">
            <tr className="border-b border-border">
              <th className="py-2 pr-3 text-left">Structure</th><th className="py-2 pr-3">Formule</th><th className="py-2 pr-3">Docs</th><th className="py-2 pr-3">Max</th><th className="py-2 pr-3">%</th><th className="py-2 pr-3">Factures</th><th className="py-2 pr-3">Tickets</th><th className="py-2 pr-3">Ordonnances</th><th className="py-2 pr-3">Caissiers</th><th className="py-2 pr-3">Docteurs</th><th className="py-2 pr-3 text-left">Fonctionnalités</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-border last:border-0">
                <td className="py-3 pr-3 font-bold">{r.name}{!r.active && <span className="ml-1 text-xs text-muted">(inactive)</span>}</td>
                <td className="py-3 pr-3 text-center">{r.plan}</td>
                <td className={`py-3 pr-3 text-center ${r.overQuota ? "font-bold text-danger" : ""}`}>{r.used}</td>
                <td className="py-3 pr-3 text-center">{r.isUnlimited ? "∞" : r.maxDocs ?? "∞"}</td>
                <td className="py-3 pr-3 text-center">{r.pct === null ? "—" : `${r.pct}%`}</td>
                <td className="py-3 pr-3 text-center">{r.invoices}</td><td className="py-3 pr-3 text-center">{r.tickets}</td><td className="py-3 pr-3 text-center">{r.prescriptions}</td>
                <td className="py-3 pr-3 text-center">{r.cashiers}{r.maxCashiers === null ? "" : `/${r.maxCashiers}`}</td>
                <td className="py-3 pr-3 text-center">{r.docteurs}{r.maxDocteurs === null ? "" : `/${r.maxDocteurs}`}</td>
                <td className="py-3 pr-3">
                  <div className="flex max-w-[260px] flex-wrap gap-1">
                    {PLAN_FEATURES.map((f) => <span key={f.value} className={`rounded px-1 py-0.5 text-[9px] ${r.isUnlimited || r.features.includes(f.value) ? "bg-accent-light text-accent-text" : "bg-bg text-muted"}`}>{f.label}</span>)}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
