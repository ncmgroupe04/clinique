import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import ScreenHeader from "../../screen-header";
import { formatFcfa, subscriptionStatus, type PlatformStructure } from "@/lib/platform";
import { PLAN_FEATURES } from "@/lib/plan-features";

function daysAgo(days: number): string { return new Date(Date.now() - days * 86_400_000).toISOString(); }

export default async function AdminProduitPage() {
  await connection();
  const user = await requireUser();
  if (user.role !== "platform_admin") redirect("/tableau");
  const supabase = createServiceClient();

  const [{ data: structures }, { data: plans }, { data: auditRecent }, { data: profiles }] = await Promise.all([
    supabase.from("structures").select("id, name, active, suspended, created_at, subscription_ends_at, plan_id, registration_fee_paid").order("created_at"),
    supabase.from("subscription_plans").select("id, name, monthly_price"),
    supabase.from("audit_log").select("structure_id, created_at, action").gte("created_at", daysAgo(30)).limit(5000),
    supabase.from("profiles").select("structure_id, active"),
  ]);

  const planMap = new Map((plans ?? []).map((p) => [p.id as string, p]));
  const all = (structures ?? []) as (PlatformStructure & { name: string; created_at: string })[];
  const activeIds = new Set((auditRecent ?? []).map((a) => a.structure_id).filter(Boolean) as string[]);
  const userCounts = new Map<string, number>();
  for (const p of profiles ?? []) {
    if (!p.active || !p.structure_id) continue;
    const id = p.structure_id as string;
    userCounts.set(id, (userCounts.get(id) ?? 0) + 1);
  }

  const now = new Date();
  const activeSubs = all.filter((s) => subscriptionStatus(s, now) === "actif");
  const mrr = activeSubs.reduce((sum, s) => sum + (s.plan_id ? planMap.get(s.plan_id as string)?.monthly_price ?? 25000 : 25000), 0);
  const planPrice = (s: (PlatformStructure & { name: string }) | undefined) => s?.plan_id ? planMap.get(s.plan_id as string)?.monthly_price ?? 25000 : 25000;

  const createdThisMonth = all.filter((s) => s.created_at.slice(0, 10) >= now.toISOString().slice(0, 10).slice(0, 8) + "01");
  const newMrr = createdThisMonth.reduce((sum, s) => sum + (subscriptionStatus(s, now) === "actif" ? planPrice(s) : 0), 0);
  const lostMrr = all.filter((s) => subscriptionStatus(s, now) !== "actif").reduce((sum, s) => sum + planPrice(s), 0);
  const churn = all.length ? Math.round(((all.length - activeSubs.length) / all.length) * 100) : 0;
  const retention = activeSubs.length ? Math.round((activeSubs.filter((s) => activeIds.has(s.id)).length / activeSubs.length) * 100) : 0;
  const arpu = activeSubs.length ? Math.round(mrr / activeSubs.length) : 0;
  const inactive = all.filter((s) => !activeIds.has(s.id)).length;
  const trialConversion = all.filter((s) => s.created_at < daysAgo(7)).length
    ? Math.round((all.filter((s) => s.created_at < daysAgo(7) && subscriptionStatus(s, now) === "actif").length / all.filter((s) => s.created_at < daysAgo(7)).length) * 100)
    : 0;

  const documents = activeSubs.length ? Math.round((auditRecent ?? []).filter((a) => a.action?.includes("create")).length / Math.max(1, activeSubs.length)) : 0;

  const cohorts = Object.entries(all.reduce<Record<string, number>>((acc, s) => {
    const cohort = s.created_at.slice(0, 7);
    acc[cohort] = (acc[cohort] ?? 0) + 1;
    return acc;
  }, {})).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12);

  const featureAdoption = PLAN_FEATURES.map((f) => ({
    feature: f.label,
    count: activeSubs.filter((s) => {
      if (!s.plan_id) return true;
      const plan = planMap.get(s.plan_id as string) as { features?: string[]; is_unlimited?: boolean } | undefined;
      return plan?.is_unlimited || (plan?.features ?? []).includes(f.value);
    }).length,
  }));

  return (
    <div className="flex flex-1 flex-col gap-[26px]">
      <ScreenHeader title="Produit" subtitle="Adoption, rétention, churn, MRR movement, cohortes, usage, inactivité, conversion." />
      <div className="card grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: "MRR", value: formatFcfa(mrr) }, { label: "Nouveau MRR", value: formatFcfa(newMrr) }, { label: "MRR perdu", value: formatFcfa(lostMrr) }, { label: "Churn", value: `${churn}%` },
          { label: "Rétention 30 j", value: `${retention}%` }, { label: "Conversion essai", value: `${trialConversion}%` }, { label: "ARPU", value: formatFcfa(arpu) }, { label: "LTV estimée", value: formatFcfa(arpu * 12) },
          { label: "Documents créés 30 j", value: String((auditRecent ?? []).filter((a) => a.action?.includes("create")).length) }, { label: "Docs actif / structure", value: String(documents) }, { label: "Structures inactives 30 j", value: String(inactive) }, { label: "Structures actives", value: String(activeSubs.length) },
        ].map((k) => <div key={k.label} className="text-center"><p className="text-xs font-bold text-muted">{k.label}</p><p className="mt-1 text-lg font-extrabold">{k.value}</p></div>)}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="card"><h2 className="mb-3 font-extrabold">Cohortes création</h2>{cohorts.map(([month, count]) => <div key={month} className="flex justify-between border-b border-border py-1 text-sm"><span>{month}</span><b>{count}</b></div>)}</section>
        <section className="card"><h2 className="mb-3 font-extrabold">Fonctionnalités disponibles</h2>{featureAdoption.map((f) => <div key={f.feature} className="flex justify-between border-b border-border py-1 text-sm"><span>{f.feature}</span><b>{f.count}</b></div>)}</section>
        <section className="card"><h2 className="mb-3 font-extrabold">Top consumers (utilisateurs)</h2>{[...userCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([id, count]) => <div key={id} className="flex justify-between border-b border-border py-1 text-sm"><span>{all.find((s) => s.id === id)?.name ?? id}</span><b>{count}</b></div>)}</section>
        <section className="card"><h2 className="mb-3 font-extrabold">Formules utilisées</h2>{(plans ?? []).map((p) => <div key={p.id as string} className="flex justify-between border-b border-border py-1 text-sm"><span>{p.name as string}</span><b>{all.filter((s) => s.plan_id === p.id).length}</b></div>)}</section>
      </div>
    </div>
  );
}
