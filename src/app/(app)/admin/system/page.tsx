import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import ScreenHeader from "../../screen-header";

export default async function AdminSystemPage() {
  await connection();
  const user = await requireUser();
  if (user.role !== "platform_admin") redirect("/tableau");
  const supabase = createServiceClient();

  const [{ data: errors }, { data: backups }] = await Promise.all([
    supabase.from("system_errors").select("id, message, route, digest, level, created_at").order("created_at", { ascending: false }).limit(200),
    supabase.from("system_backups").select("id, kind, status, started_at, finished_at, location, details").order("started_at", { ascending: false }).limit(50),
  ]);

  return (
    <div className="flex flex-1 flex-col gap-[26px]">
      <ScreenHeader title="Système" subtitle="Santé, erreurs, logs, backups / restauration, incidents, monitoring.">
        <a href="/api/health" className="btn-secondary" style={{ height: 44 }}>Santé API</a>
      </ScreenHeader>
      <section className="card">
        <h2 className="mb-3 font-extrabold">Erreurs récentes</h2>
        <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-sm"><thead className="text-xs uppercase text-muted"><tr className="border-b border-border"><th className="py-2 pr-3 text-left">Date</th><th className="py-2 pr-3">Niveau</th><th className="py-2 pr-3 text-left">Route</th><th className="py-2 pr-3 text-left">Message</th><th className="py-2 pr-3">Digest</th></tr></thead><tbody>
          {(errors ?? []).map((e) => <tr key={e.id as number} className="border-b border-border last:border-0"><td className="py-2 pr-3 text-xs">{new Date(e.created_at as string).toLocaleString("fr-FR")}</td><td className="py-2 pr-3 text-center">{e.level as string}</td><td className="py-2 pr-3 text-xs">{(e.route as string | null) ?? "—"}</td><td className="py-2 pr-3">{e.message as string}</td><td className="py-2 pr-3 text-xs">{(e.digest as string | null) ?? "—"}</td></tr>)}
          {!errors?.length && <tr><td colSpan={5} className="py-8 text-center text-muted">Aucune erreur.</td></tr>}
        </tbody></table></div>
      </section>
      <section className="card"><h2 className="mb-3 font-extrabold">Sauvegardes / restauration</h2>{(backups ?? []).map((b) => <p key={b.id as string} className="border-b border-border py-1 text-sm"><b>{b.kind as string}</b> · {b.status as string} · {new Date(b.started_at as string).toLocaleString("fr-FR")}</p>)}{!backups?.length && <p className="text-sm text-muted">Aucun test de sauvegarde enregistré. Voir `docs/BACKUP_RESTORE.md` ; ne pas considérer le backup comme testé.</p>}</section>
    </div>
  );
}
