"use client";

import { useState } from "react";
import SelectField from "@/components/select-field";
import { createPlatformAnnouncement, setPlatformAnnouncementActive, togglePlatformFeatureFlag } from "@/app/actions/communications";

export type AnnouncementRow = {
  id: string; title: string; body: string | null; audience: string; structure_id: string | null; active: boolean; starts_at: string; ends_at: string | null;
};
export type FeatureFlagRow = { key: string; enabled: boolean; description: string | null; audience: string };
export type StructureOption = { id: string; name: string };

export default function CommunicationsClient({
  announcements, flags, structures, maintenanceMode,
}: { announcements: AnnouncementRow[]; flags: FeatureFlagRow[]; structures: StructureOption[]; maintenanceMode: boolean }) {
  const [query, setQuery] = useState("");
  const filtered = announcements.filter((a) => !query || [a.title, a.body, a.audience].filter(Boolean).some((v) => String(v).toLowerCase().includes(query.toLowerCase())));

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_360px]">
      <section className="space-y-4">
        <div className="card">
          <h2 className="text-lg font-extrabold">Annonces plateforme</h2>
          <form action={async (formData: FormData) => { await createPlatformAnnouncement(formData); }} className="mt-3 grid gap-2 sm:grid-cols-2">
            <input name="title" required maxLength={200} className="input sm:col-span-2" placeholder="Titre" />
            <textarea name="body" rows={4} maxLength={5000} className="in sm:col-span-2" placeholder="Message…" style={{ height: "auto" }} />
            <SelectField name="audience" className="input" defaultValue="all" options={[
              { value: "all", label: "Tous" },
              { value: "structure_admin", label: "Admins structure" },
              { value: "cashier", label: "Caissiers" },
              { value: "docteur", label: "Docteurs" },
              { value: "platform_admin", label: "Super Admins" },
            ]} />
            <SelectField name="structure_id" className="input" defaultValue="" options={[{ value: "", label: "Toutes les structures" }, ...structures.map((s) => ({ value: s.id, label: s.name }))]} />
            <input name="starts_at" type="datetime-local" className="input" />
            <input name="ends_at" type="datetime-local" className="input" />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="send_notification" value="true" /> Envoyer aussi notifications in-app</label>
            <button type="submit" className="go">Publier</button>
          </form>
        </div>
        <div className="card">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-extrabold">Historique</h2><input value={query} onChange={(e) => setQuery(e.target.value)} className="input" style={{ width: 200, height: 38 }} placeholder="Recherche…" /></div>
          {filtered.map((a) => (
            <div key={a.id} className="border-b border-border py-3 last:border-0">
              <p className="font-bold">{a.title}</p><p className="text-xs text-muted">{a.audience} · {new Date(a.starts_at).toLocaleString("fr-FR")} · {a.active ? "active" : "inactive"}</p>
              {a.body && <p className="mt-1 text-sm">{a.body}</p>}
              <form action={setPlatformAnnouncementActive} className="mt-2"><input type="hidden" name="id" value={a.id} /><input type="hidden" name="active" value={String(!a.active)} /><button className="btn-secondary" type="submit" style={{ height: 32, padding: "0 10px", fontSize: 12 }}>{a.active ? "Désactiver" : "Réactiver"}</button></form>
            </div>
          ))}
        </div>
      </section>
      <aside className="space-y-4">
        <section className="card">
          <h2 className="font-extrabold">Mode maintenance</h2>
          <p className="mt-1 text-xs text-muted">Restreint l’accès aux Super Admins.</p>
          <form action={togglePlatformFeatureFlag} className="mt-3"><input type="hidden" name="key" value="maintenance_mode" /><input type="hidden" name="enabled" value={String(!maintenanceMode)} /><button type="submit" className={maintenanceMode ? "btn-danger-solid" : "btn-secondary"} style={{ width: "100%" }}>{maintenanceMode ? "Désactiver" : "Activer"}</button></form>
        </section>
        <section className="card">
          <h2 className="font-extrabold">Feature flags</h2>
          {flags.map((f) => <form key={f.key} action={togglePlatformFeatureFlag} className="flex items-center justify-between gap-2 border-b border-border py-2"><div><p className="text-sm font-bold">{f.key}</p><p className="text-[10px] text-muted">{f.description}</p></div><input type="hidden" name="key" value={f.key} /><input type="hidden" name="enabled" value={String(!f.enabled)} /><button type="submit" className="btn-secondary" style={{ height: 32, padding: "0 10px", fontSize: 11 }}>{f.enabled ? "ON" : "OFF"}</button></form>)}
        </section>
      </aside>
    </div>
  );
}
