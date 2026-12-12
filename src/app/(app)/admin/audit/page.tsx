import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import ScreenHeader from "../../screen-header";
import DatePicker from "@/components/date-picker";
import SelectField from "@/components/select-field";

type AuditRow = {
  id: number;
  structure_id: string | null;
  user_id: string | null;
  action: string;
  ticket_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
};

function jsonShort(value: unknown): string {
  if (value === null || value === undefined) return "";
  const s = typeof value === "string" ? value : JSON.stringify(value);
  return s.length > 300 ? `${s.slice(0, 300)}…` : s;
}

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string; structure?: string; user?: string; from?: string; to?: string; q?: string; result?: string }>;
}) {
  await connection();
  const user = await requireUser();
  if (user.role !== "platform_admin") redirect("/tableau");

  const sp = await searchParams;
  const supabase = createServiceClient();
  let query = supabase
    .from("audit_log")
    .select("id, structure_id, user_id, action, ticket_id, details, created_at")
    .order("created_at", { ascending: false })
    .limit(500);

  if (sp.action) query = query.eq("action", sp.action);
  if (sp.structure) query = query.eq("structure_id", sp.structure);
  if (sp.user) query = query.eq("user_id", sp.user);
  if (sp.from) query = query.gte("created_at", `${sp.from}T00:00:00Z`);
  if (sp.to) query = query.lte("created_at", `${sp.to}T23:59:59Z`);

  const [{ data }, { data: profiles }, { data: structures }, { data: actions }] = await Promise.all([
    query,
    supabase.from("profiles").select("id, full_name").limit(2000),
    supabase.from("structures").select("id, name").order("name"),
    supabase.from("audit_log").select("action").order("action").limit(500),
  ]);

  const profileMap = new Map((profiles ?? []).map((p) => [p.id as string, p.full_name as string | null]));
  const structureMap = new Map((structures ?? []).map((s) => [s.id as string, s.name as string]));
  let rows = ((data ?? []) as AuditRow[]).map((a) => ({
    id: a.id,
    created_at: a.created_at,
    action: a.action,
    structure: a.structure_id ? structureMap.get(a.structure_id) ?? a.structure_id : "Plateforme",
    user: a.user_id ? profileMap.get(a.user_id) ?? a.user_id : "Système",
    resource: (a.details?.resource_id ?? a.details?.target_user_id ?? a.details?.structure_id ?? a.ticket_id ?? a.details?.ticket_id ?? "") as string,
    result: typeof a.details?.result === "string" ? a.details.result : typeof a.details?.success === "boolean" ? (a.details.success ? "success" : "failed") : "",
    reason: typeof a.details?.reason === "string" ? a.details.reason : "",
    ip_address: typeof a.details?.ip_address === "string" ? a.details.ip_address : "",
    user_agent: typeof a.details?.user_agent === "string" ? a.details.user_agent : "",
    before: jsonShort(a.details?.before),
    after: jsonShort(a.details?.after),
    details: jsonShort(a.details),
  }));

  if (sp.result) rows = rows.filter((r) => r.result === sp.result);
  if (sp.q) {
    const q = sp.q.toLowerCase();
    rows = rows.filter((r) => Object.values(r).some((v) => String(v).toLowerCase().includes(q)));
  }

  const actionOptions = Array.from(new Set(((actions ?? []) as { action: string }[]).map((a) => a.action))).sort();

  return (
    <div className="flex flex-1 flex-col gap-[26px]">
      <ScreenHeader title="Audit avancé" subtitle="Qui, quoi, quand, ressource, motif, IP, avant/après, résultat.">
        <a href="/api/admin/export?type=journal" className="btn-secondary" style={{ height: 44 }}>Exporter CSV</a>
      </ScreenHeader>
      <form className="card grid gap-2 sm:grid-cols-4" method="get">
        <SelectField
          name="action"
          options={[
            { value: "", label: "Toutes les actions" },
            ...actionOptions.map((a) => ({ value: a, label: a })),
          ]}
          defaultValue={sp.action ?? ""}
        />
        <SelectField
          name="structure"
          options={[
            { value: "", label: "Toutes les structures" },
            ...(structures ?? []).map((s) => ({ value: String(s.id), label: String(s.name) })),
          ]}
          defaultValue={sp.structure ?? ""}
        />
        <SelectField
          name="user"
          options={[
            { value: "", label: "Tous les utilisateurs" },
            ...(profiles ?? []).map((p) => ({
              value: String(p.id),
              label: String((p.full_name as string | null) ?? (p.id as string)),
            })),
          ]}
          defaultValue={sp.user ?? ""}
        />
        <input name="q" className="input" placeholder="Recherche…" defaultValue={sp.q ?? ""} />
        <DatePicker name="from" defaultValue={sp.from ?? ""} ariaLabel="Date de début" />
        <DatePicker name="to" defaultValue={sp.to ?? ""} ariaLabel="Date de fin" />
        <SelectField
          name="result"
          options={[
            { value: "", label: "Tous résultats" },
            { value: "success", label: "success" },
            { value: "failed", label: "failed" },
          ]}
          defaultValue={sp.result ?? ""}
        />
        <button type="submit" className="btn-primary" style={{ height: 52 }}>Filtrer</button>
      </form>
      <section className="card overflow-x-auto">
        <table className="w-full min-w-[1200px] text-sm">
          <thead className="text-xs uppercase text-muted"><tr className="border-b border-border"><th className="py-2 pr-3 text-left">Date</th><th className="py-2 pr-3 text-left">Action</th><th className="py-2 pr-3 text-left">Structure</th><th className="py-2 pr-3 text-left">Utilisateur</th><th className="py-2 pr-3 text-left">Ressource</th><th className="py-2 pr-3 text-left">Motif / détails</th></tr></thead>
          <tbody>
            {rows.map((r) => <tr key={r.id} className="border-b border-border last:border-0 align-top"><td className="py-3 pr-3 text-xs">{new Date(r.created_at).toLocaleString("fr-FR")}</td><td className="py-3 pr-3 font-bold">{r.action}</td><td className="py-3 pr-3">{r.structure}</td><td className="py-3 pr-3">{r.user}</td><td className="py-3 pr-3 text-xs">{r.resource}</td><td className="py-3 pr-3"><p className="text-xs">{r.reason}</p><p className="mt-1 text-[11px] text-muted">{r.details}</p></td></tr>)}
            {!rows.length && <tr><td colSpan={6} className="py-8 text-center text-muted">Aucun événement.</td></tr>}
          </tbody>
        </table>
      </section>
    </div>
  );
}
