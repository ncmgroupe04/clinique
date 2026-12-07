"use client";

import { useActionState, useState } from "react";
import { replySupportTicket, updateSupportStatus } from "@/app/actions/platform";
import {
  updateSupportDetails,
  addSupportTemplate,
  mergeSupportTicket,
  submitSupportSatisfaction,
} from "@/app/actions/support-admin";

type TicketRow = {
  id: string;
  structure_id: string;
  subject: string;
  message: string;
  status: string;
  priority: string;
  created_at: string;
  updated_at: string;
  structure_name: string;
  assigned_to?: string | null;
  category?: string | null;
  tags?: string[] | null;
  sla_due_at?: string | null;
  first_response_at?: string | null;
  resolved_at?: string | null;
  escalated_at?: string | null;
  merged_into_id?: string | null;
  satisfaction?: number | null;
};

type Msg = {
  id: string;
  ticket_id: string;
  body: string;
  created_at: string;
  kind?: string | null;
  author_id?: string | null;
  attachments?: { name: string; url: string }[] | null;
};

type Template = { id: string; title: string; body: string; category?: string | null };

const STATUS = ["ouvert", "en_cours", "resolu", "ferme"];
const PRIORITIES = ["faible", "normal", "urgent"];
const PAGE_SIZE = 12;

function slaState(t: TicketRow): { label: string; className: string } {
  if (!t.sla_due_at || t.status === "resolu" || t.status === "ferme") return { label: "SLA ok", className: "text-muted" };
  const due = new Date(t.sla_due_at).getTime();
  if (Date.now() > due) return { label: "SLA dépassé", className: "font-bold text-danger" };
  if (Date.now() > due - 24 * 3600_000) return { label: "SLA proche", className: "font-bold text-orange-600" };
  return { label: "SLA ok", className: "text-muted" };
}

type Attachment = { name: string; url: string };

function safeAttachments(value: unknown): Attachment[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 10).flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const raw = item as { name?: unknown; url?: unknown };
    if (typeof raw.url !== "string" || typeof raw.name !== "string") return [];
    try {
      const url = new URL(raw.url);
      if (url.protocol !== "https:") return [];
      return [{ name: raw.name.slice(0, 120) || url.hostname, url: url.toString() }];
    } catch {
      return [];
    }
  });
}

export default function SupportClient({
  tickets,
  messages,
  supportEmail,
  assignees = [],
  templates = [],
  currentUserId,
  currentUserRole,
}: {
  tickets: TicketRow[];
  messages: Msg[];
  supportEmail: string;
  assignees?: { id: string; name: string }[];
  templates?: Template[];
  currentUserId?: string;
  currentUserRole?: string;
}) {
  const [activeId, setActiveId] = useState<string | null>(tickets[0]?.id ?? null);
  const [state, replyAction, pending] = useActionState(replySupportTicket, undefined);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [assignedFilter, setAssignedFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [tagFilter, setTagFilter] = useState("");
  const [sort, setSort] = useState("recent");
  const [page, setPage] = useState(1);
  const [replyBody, setReplyBody] = useState("");
  const [attachments, setAttachments] = useState("");
  const [kind, setKind] = useState("reply");

  const active = tickets.find((t) => t.id === activeId) ?? null;
  const isPlatformAdmin = currentUserRole === "platform_admin";

  const categories = Array.from(new Set(tickets.map((t) => t.category).filter(Boolean) as string[]));
  const filtered = tickets.filter((t) => {
    const q = query.trim().toLowerCase();
    if (q && ![t.subject, t.message, t.structure_name, t.category, ...(t.tags ?? [])].filter(Boolean).some((v) => String(v).toLowerCase().includes(q))) return false;
    if (statusFilter !== "all" && t.status !== statusFilter) return false;
    if (priorityFilter !== "all" && t.priority !== priorityFilter) return false;
    if (assignedFilter === "unassigned" && t.assigned_to) return false;
    if (assignedFilter === "me" && t.assigned_to !== currentUserId) return false;
    if (assignedFilter !== "all" && assignedFilter !== "unassigned" && assignedFilter !== "me" && t.assigned_to !== assignedFilter) return false;
    if (categoryFilter !== "all" && (t.category ?? "") !== categoryFilter) return false;
    if (tagFilter.trim() && !(t.tags ?? []).some((tag) => tag.toLowerCase().includes(tagFilter.trim().toLowerCase()))) return false;
    return true;
  }).sort((a, b) => {
    if (sort === "priority") return PRIORITIES.indexOf(b.priority) - PRIORITIES.indexOf(a.priority);
    if (sort === "sla") return (a.sla_due_at ?? "9999").localeCompare(b.sla_due_at ?? "9999");
    if (sort === "oldest") return a.created_at.localeCompare(b.created_at);
    return b.created_at.localeCompare(a.created_at);
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const thread = messages.filter((m) => m.ticket_id === activeId && (isPlatformAdmin || m.kind !== "internal_note"));

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[360px_1fr]">
      <section className="card space-y-2">
        <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-muted">Demandes</h2>
        <input value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} className="in" placeholder="Recherche…" style={{ height: 42, padding: "0 12px" }} />
        <div className="grid grid-cols-2 gap-1">
          <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="input" style={{ height: 38 }}><option value="all">Tous statuts</option>{STATUS.map((s) => <option key={s} value={s}>{s}</option>)}</select>
          <select value={priorityFilter} onChange={(e) => { setPriorityFilter(e.target.value); setPage(1); }} className="input" style={{ height: 38 }}><option value="all">Toute priorité</option>{PRIORITIES.map((s) => <option key={s} value={s}>{s}</option>)}</select>
          <select value={assignedFilter} onChange={(e) => { setAssignedFilter(e.target.value); setPage(1); }} className="input" style={{ height: 38 }}><option value="all">Tous assignés</option><option value="unassigned">Non assignés</option><option value="me">Moi</option>{assignees.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
          <select value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }} className="input" style={{ height: 38 }}><option value="all">Toutes catégories</option>{categories.map((c) => <option key={c} value={c}>{c}</option>)}</select>
          <input value={tagFilter} onChange={(e) => { setTagFilter(e.target.value); setPage(1); }} className="input" placeholder="Tag" style={{ height: 38 }} />
          <select value={sort} onChange={(e) => setSort(e.target.value)} className="input" style={{ height: 38 }}><option value="recent">Récents</option><option value="oldest">Anciens</option><option value="priority">Priorité</option><option value="sla">SLA</option></select>
        </div>
        {!tickets.length && <p className="text-sm text-muted">Aucune demande.</p>}
        {tickets.length > 0 && !filtered.length && <p className="text-sm text-muted">Aucun résultat.</p>}
        {pageItems.map((t) => {
          const sla = slaState(t);
          return (
            <button key={t.id} type="button" onClick={() => setActiveId(t.id)} className={`w-full rounded-xl p-3 text-left transition-colors ${activeId === t.id ? "bg-accent-light" : "hover:bg-bg"}`}>
              <p className="truncate text-sm font-bold text-ink">{t.subject}</p>
              <p className="text-[11px] text-muted">{t.structure_name} · {t.status} · {t.priority}</p>
              <p className={`text-[10px] ${sla.className}`}>{sla.label}{t.category ? ` · ${t.category}` : ""}</p>
            </button>
          );
        })}
        <div className="flex items-center justify-between pt-2 text-xs">
          <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => p - 1)} className="btn-secondary" style={{ height: 32, padding: "0 10px" }}>Précédent</button>
          <span>{safePage}/{totalPages}</span>
          <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => p + 1)} className="btn-secondary" style={{ height: 32, padding: "0 10px" }}>Suivant</button>
        </div>
        <p className="text-[11px] text-muted">Support e-mail : {supportEmail}</p>
      </section>

      <section className="card flex flex-col gap-4">
        {!active ? <p className="text-sm text-muted">Sélectionnez une demande.</p> : (
          <>
            <div>
              <h2 className="text-lg font-extrabold text-ink">{active.subject}</h2>
              <p className="text-xs text-muted">{active.structure_name} · {active.priority} · {new Date(active.created_at).toLocaleString("fr-FR")}</p>
              {(active.tags ?? []).length > 0 && <div className="mt-1 flex flex-wrap gap-1">{(active.tags ?? []).map((t) => <span key={t} className="rounded bg-bg px-1 py-0.5 text-[10px]">{t}</span>)}</div>}
              <p className="mt-3 whitespace-pre-wrap text-sm">{active.message}</p>
              {(active.first_response_at || active.resolved_at || active.escalated_at || active.satisfaction) && (
                <p className="mt-2 text-[11px] text-muted">1re réponse {active.first_response_at ? new Date(active.first_response_at).toLocaleString("fr-FR") : "—"} · résolu {active.resolved_at ? new Date(active.resolved_at).toLocaleString("fr-FR") : "—"} · satisfaction {active.satisfaction ?? "—"}</p>
              )}
            </div>

            <form action={updateSupportDetails} className="grid grid-cols-1 gap-2 rounded-xl border border-border p-3 sm:grid-cols-2">
              <input type="hidden" name="id" value={active.id} />
              <select name="assigned_to" className="input" defaultValue={active.assigned_to ?? ""}><option value="">Non assigné</option>{assignees.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
              <select name="priority" className="input" defaultValue={active.priority}>{PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}</select>
              <input name="category" className="input" placeholder="Catégorie" defaultValue={active.category ?? ""} />
              <input name="tags" className="input" placeholder="tags, séparés, virgule" defaultValue={(active.tags ?? []).join(",")} />
              <input name="sla_due_at" type="datetime-local" className="input" defaultValue={active.sla_due_at ? active.sla_due_at.slice(0, 16) : ""} />
              <button type="submit" className="btn-secondary">Enregistrer détails</button>
            </form>

            <div className="space-y-2 border-t border-border pt-3">
              {thread.map((m) => (
                <div key={m.id} className={`rounded-xl p-3 text-sm ${m.kind === "internal_note" ? "bg-amber-50" : "bg-bg"}`}>
                  <p className="text-[11px] text-muted">{m.kind === "internal_note" ? "Note interne" : "Réponse"} · {new Date(m.created_at).toLocaleString("fr-FR")}</p>
                  <p className="mt-1 whitespace-pre-wrap">{m.body}</p>
                  {safeAttachments(m.attachments).length > 0 && <ul className="mt-1 list-disc pl-4 text-xs">{safeAttachments(m.attachments).map((a, i) => <li key={i}><a href={a.url} target="_blank" rel="noopener noreferrer nofollow" className="underline">{a.name}</a></li>)}</ul>}
                </div>
              ))}
              {!thread.length && <p className="text-xs text-muted">Aucune réponse.</p>}
            </div>

            <form action={replyAction} onSubmit={() => setReplyBody("")} className="space-y-2 border-t border-border pt-3">
              <input type="hidden" name="ticket_id" value={active.id} />
              <div className="flex flex-wrap items-center gap-2">
                <select name="kind" value={kind} onChange={(e) => setKind(e.target.value)} className="input" style={{ width: 170 }} disabled={!isPlatformAdmin}><option value="reply">Réponse client</option><option value="internal_note">Note interne</option></select>
                {templates.length > 0 && <select className="input" style={{ width: 200 }} onChange={(e) => { const t = templates.find((x) => x.id === e.target.value); if (t) setReplyBody(t.body); }} value=""><option value="">Templates…</option>{templates.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select>}
              </div>
              <textarea name="body" required rows={3} placeholder="Votre réponse…" className="in" value={replyBody} onChange={(e) => setReplyBody(e.target.value)} style={{ height: "auto", paddingTop: 12, paddingBottom: 12 }} />
              <input name="attachments" value={attachments} onChange={(e) => setAttachments(e.target.value)} className="input" placeholder="Pièces jointes : Nom|https://… ; Nom2|https://…" />
              {state?.message && <p className="text-sm text-danger">{state.message}</p>}
              <button type="submit" disabled={pending} className="btn-primary" style={{ height: 42, padding: "0 18px", borderRadius: 12, fontSize: 13, width: "auto" }}>{pending ? "Envoi…" : kind === "internal_note" ? "Ajouter note" : "Répondre"}</button>
            </form>

            <form action={updateSupportStatus} className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
              <input type="hidden" name="id" value={active.id} />
              <select name="status" defaultValue={active.status} className="input" style={{ width: 160 }}>{STATUS.map((s) => <option key={s} value={s}>{s}</option>)}</select>
              <button type="submit" className="btn-secondary" style={{ height: 42, padding: "0 16px", borderRadius: 12, fontSize: 13 }}>Changer le statut</button>
              {(active.status === "resolu" || active.status === "ferme") && <span className="text-xs text-muted">Clos / résolu</span>}
            </form>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {isPlatformAdmin && (
                <form action={mergeSupportTicket} className="flex gap-1"><input type="hidden" name="id" value={active.id} /><input name="merged_into_id" className="input" placeholder="Ticket ID cible" /><button className="btn-secondary" type="submit" style={{ height: 42 }}>Fusionner</button></form>
              )}
              <form action={submitSupportSatisfaction} className="flex gap-1"><input type="hidden" name="id" value={active.id} /><select name="satisfaction" className="input" defaultValue="5">{[1,2,3,4,5].map((n) => <option key={n} value={n}>{n}</option>)}</select><button className="btn-secondary" type="submit" style={{ height: 42 }}>Satisfaction</button></form>
            </div>

            {isPlatformAdmin && templates.length === 0 && (
              <form action={addSupportTemplate} className="hidden"><input name="title" value="" readOnly /><input name="body" value="" readOnly /></form>
            )}
          </>
        )}
      </section>
    </div>
  );
}
