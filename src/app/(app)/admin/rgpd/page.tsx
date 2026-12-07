import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import ScreenHeader from "../../screen-header";
import { anonymizeStructure, rectifyStructureContact, softDeleteStructure } from "@/app/actions/rgpd";

async function anonymizeStructureForm(formData: FormData): Promise<void> {
  "use server";
  await anonymizeStructure(formData);
}

async function softDeleteStructureForm(formData: FormData): Promise<void> {
  "use server";
  await softDeleteStructure(formData);
}

export default async function AdminRgpdPage() {
  await connection();
  const user = await requireUser();
  if (user.role !== "platform_admin") redirect("/tableau");
  const supabase = createServiceClient();

  const [{ data: structures }, { data: requests }] = await Promise.all([
    supabase.from("structures").select("id, name, contact_email, phone, address").order("name").limit(500),
    supabase.from("rgpd_requests").select("id, structure_id, kind, status, created_at").order("created_at", { ascending: false }).limit(50),
  ]);
  const nameById = new Map((structures ?? []).map((s) => [s.id as string, s.name as string]));

  return (
    <div className="flex flex-1 flex-col gap-[26px]">
      <ScreenHeader title="RGPD / données" subtitle="Accès, rectification, export, anonymisation, suppression douce, suivi.">
      </ScreenHeader>
      <section className="card overflow-x-auto">
        <table className="w-full min-w-[1000px] text-sm">
          <thead className="text-xs uppercase text-muted"><tr className="border-b border-border"><th className="py-2 pr-3 text-left">Structure</th><th className="py-2 pr-3">Email</th><th className="py-2 pr-3">Tél.</th><th className="py-2 pr-3 text-left">Adresse</th><th className="py-2 pr-3">Actions</th></tr></thead>
          <tbody>
            {(structures ?? []).map((s) => (
              <tr key={s.id as string} className="border-b border-border last:border-0 align-top">
                <td className="py-3 pr-3 font-bold">{s.name as string}</td>
                <td className="py-3 pr-3 text-xs">{(s.contact_email as string | null) ?? "—"}</td>
                <td className="py-3 pr-3">{(s.phone as string | null) ?? "—"}</td>
                <td className="py-3 pr-3 text-xs">{(s.address as string | null) ?? "—"}</td>
                <td className="py-3 pr-3">
                  <div className="flex flex-col gap-2">
                    <form method="post" action={`/api/admin/rgpd/export?id=${s.id}`}><button type="submit" className="btn-secondary" style={{ height: 34, padding: "0 10px", fontSize: 12, width: "auto" }}>Exporter JSON</button></form>
                    <form action={rectifyStructureContact} className="grid gap-1"><input type="hidden" name="id" value={s.id as string} /><input name="contact_email" type="email" defaultValue={(s.contact_email as string | null) ?? ""} className="input" style={{ height: 34 }} placeholder="Email" /><input name="phone" defaultValue={(s.phone as string | null) ?? ""} className="input" style={{ height: 34 }} placeholder="Tél" /><input name="address" defaultValue={(s.address as string | null) ?? ""} className="input" style={{ height: 34 }} placeholder="Adresse" /><button className="btn-secondary" type="submit" style={{ height: 34 }}>Rectifier</button></form>
                    <form action={anonymizeStructureForm} className="grid gap-1"><input type="hidden" name="id" value={s.id as string} /><input name="confirm" placeholder="ANONYMISER" className="input" style={{ height: 34 }} /><button className="btn-danger-solid" type="submit" style={{ height: 34, width: "auto" }}>Anonymiser</button></form>
                    <form action={softDeleteStructureForm} className="grid gap-1"><input type="hidden" name="id" value={s.id as string} /><input name="confirm" placeholder="SUPPRIMER" className="input" style={{ height: 34 }} /><button className="btn-danger-solid" type="submit" style={{ height: 34, width: "auto" }}>Suppression douce</button></form>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card">
        <h2 className="mb-3 font-extrabold">Historique RGPD</h2>
        {(requests ?? []).map((r) => <p key={r.id as string} className="border-b border-border py-1 text-xs"><b>{r.kind as string}</b> · {(r.structure_id && nameById.get(r.structure_id as string)) || "—"} · {r.status as string} · {new Date(r.created_at as string).toLocaleString("fr-FR")}</p>)}
      </section>
    </div>
  );
}
