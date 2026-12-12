"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { cancelTicketAction, restoreTicket } from "@/app/actions/tickets";
import { formatCfa, formatReceipt, formatDateTime } from "@/lib/format";
import Pagination from "../pagination";

type Ticket = {
  id: string;
  year: number;
  number: number;
  patient_name: string;
  service_name: string;
  total: number;
  advance: number;
  remaining: number;
  status: string;
  cancel_reason: string | null;
  created_by: string;
  created_at: string;
  print_count: number;
};

export default function HistoriqueClient({
  tickets,
  viewerId,
  isAdmin,
}: {
  tickets: Ticket[];
  viewerId: string;
  isAdmin: boolean;
}) {
  const [cancelingId, setCancelingId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;
  const [state, action, pending] = useActionState(cancelTicketAction, undefined);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (state?.success) setCancelingId(null);
  }, [state]);

  const start = (page - 1) * PAGE_SIZE;
  const visible = tickets.slice(start, start + PAGE_SIZE);

  if (tickets.length === 0) {
    return (
      <div className="card flex flex-col items-center gap-2 py-12 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-accent-light text-accent-text">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 9V6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v3a2.5 2.5 0 0 0 0 5v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3a2.5 2.5 0 0 0 0-5z" />
          </svg>
        </span>
        <p className="font-bold text-ink">Aucun ticket pour ces critères</p>
        <p className="text-sm text-muted">Les tickets créés apparaîtront ici.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        {visible.map((t) => {
          const cancelled = t.status === "annule";
          return (
            <li
              key={t.id}
              className="card group min-w-0 p-4 transition-all hover:-translate-y-0.5 hover:border-accent hover:shadow-[0_12px_28px_rgba(11,31,42,0.08)]"
            >
              <div className="flex items-start gap-4">
                <span
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] text-[11px] font-extrabold ${
                    cancelled ? "bg-bg text-muted" : "bg-accent-light text-accent-text"
                  }`}
                  aria-hidden="true"
                >
                  {String(t.number).padStart(3, "0")}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-extrabold text-ink" style={{ fontFamily: "var(--font-display)" }}>
                      {formatReceipt(t.year, t.number)} — {t.patient_name}
                    </p>
                    <span className={`shrink-0 rounded-[8px] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${
                      cancelled ? "bg-danger/10 text-danger" : "bg-accent-light text-accent-text"
                    }`}>
                      {cancelled ? "Annulé" : "Valide"}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[12.5px] font-semibold text-muted">{t.service_name}</p>
                  <p className="mt-1 text-[11px] font-semibold text-muted/80">
                    {formatDateTime(t.created_at)}
                    <span className="mx-1.5 text-border">·</span>
                    <span className={cancelled ? "text-muted line-through" : "text-accent-text"}>{formatCfa(t.total)}</span>
                    <span className="mx-1.5 text-border">·</span>
                    Avance {formatCfa(t.advance)} · Reste {formatCfa(t.remaining)}
                  </p>
                  {t.cancel_reason && (
                    <p className="mt-1 text-[11px] font-semibold italic text-danger">Motif : {t.cancel_reason}</p>
                  )}
                </div>

                <div className="flex shrink-0 flex-col gap-2">
                  <Link
                    href={`/tickets/${t.id}`}
                    className="btn-secondary text-[13px]"
                    style={{ width: "auto", padding: "0 18px" }}
                  >
                    Voir le reçu
                  </Link>
                  {t.status === "actif" && (isAdmin || t.created_by === viewerId) && (
                    <button
                      type="button"
                      onClick={() => setCancelingId(t.id)}
                      className="text-[12px] font-bold text-danger hover:underline"
                    >
                      Annuler le ticket
                    </button>
                  )}
                  {cancelled && isAdmin && (
                    <form action={restoreTicket}>
                      <input type="hidden" name="ticket_id" value={t.id} />
                      <button type="submit" className="text-[12px] font-bold text-accent hover:underline">
                        Rétablir
                      </button>
                    </form>
                  )}
                </div>
              </div>

              {cancelingId === t.id && (
                <form action={action} className="mt-3 flex flex-wrap items-start gap-2 border-t border-border pt-3">
                  <input type="hidden" name="ticket_id" value={t.id} />
                  <input name="reason" placeholder="Motif d'annulation" required className="input min-w-[200px] flex-1" />
                  <button type="submit" disabled={pending} className="btn-danger-solid text-[14px]">
                    {pending ? "…" : "Annuler le ticket"}
                  </button>
                  <button type="button" onClick={() => setCancelingId(null)} className="btn-secondary text-[14px]">
                    Retour
                  </button>
                </form>
              )}
            </li>
          );
        })}
      </ul>
      <Pagination
        total={tickets.length}
        page={page}
        pageSize={PAGE_SIZE}
        onPageChange={(p) => { setPage(p); setCancelingId(null); }}
      />
    </div>
  );
}
