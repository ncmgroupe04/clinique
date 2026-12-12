"use client";

import { useState } from "react";
import Link from "next/link";
import Pagination from "../pagination";

type Invoice = {
  id: string;
  year: number;
  number: number;
  patient_name: string;
  total: number;
  status: string;
  created_at: string;
};

function fcfa(v: number): string {
  return `${v.toLocaleString("fr-FR")} F`;
}

export default function FacturesClient({ invoices }: { invoices: Invoice[] }) {
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;
  const start = (page - 1) * PAGE_SIZE;
  const visible = invoices.slice(start, start + PAGE_SIZE);

  if (invoices.length === 0) {
    return (
      <div className="card flex flex-col items-center gap-2 py-12 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-accent-light text-accent-text">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 3h9l4 4v14H6z" /><path d="M9 11h7M9 15h7M9 19h4" />
          </svg>
        </span>
        <p className="font-bold text-ink">Aucune facture pour le moment</p>
        <p className="text-sm text-muted">Les factures créées apparaîtront ici.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {visible.map((inv) => {
          const cancelled = inv.status === "annule";
          return (
            <li
              key={inv.id}
              className="card group flex min-w-0 items-center gap-4 p-4 transition-all hover:-translate-y-0.5 hover:border-accent hover:shadow-[0_12px_28px_rgba(11,31,42,0.08)]"
            >
              <span
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] text-[11px] font-extrabold ${
                  cancelled ? "bg-bg text-muted" : "bg-accent-light text-accent-text"
                }`}
                aria-hidden="true"
              >
                {String(inv.number).padStart(3, "0")}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate font-extrabold text-ink" style={{ fontFamily: "var(--font-display)" }}>
                    Facture {inv.year}-{String(inv.number).padStart(4, "0")}
                  </p>
                  {cancelled && (
                    <span className="shrink-0 rounded-[8px] bg-danger/10 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-danger">
                      Annulée
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-[12.5px] font-semibold text-muted">{inv.patient_name}</p>
                <p className="mt-1 text-[11px] font-semibold text-muted/80">
                  {new Date(inv.created_at).toLocaleDateString("fr-FR")}
                  <span className="mx-1.5 text-border">·</span>
                  <span className={cancelled ? "text-muted line-through" : "text-accent-text"}>{fcfa(inv.total)}</span>
                </p>
              </div>

              <Link
                href={`/factures/${inv.id}`}
                className="btn-secondary shrink-0 text-[13px]"
                style={{ width: "auto", padding: "0 18px" }}
                aria-label={`Voir la facture ${inv.year}-${String(inv.number).padStart(4, "0")}`}
              >
                Voir
              </Link>
            </li>
          );
        })}
      </ul>
      <Pagination total={invoices.length} page={page} pageSize={PAGE_SIZE} onPageChange={setPage} />
    </div>
  );
}
