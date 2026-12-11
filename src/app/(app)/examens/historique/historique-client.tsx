"use client";

import { useState } from "react";
import ExamPaper, {
  ExamPrintStyles,
  splitPatientName,
  type ExamPaperFormat,
  type ExamPaperLine,
} from "../examen-paper";

export type ExamenRow = {
  id: string;
  reference?: string | null;
  patient_name: string;
  patient_age: string | null;
  created_at: string;
  status: string;
  cancel_reason: string | null;
  print_count: number | null;
  number: string;
  items: {
    label: string;
    sort_order: number | null;
  }[];
};

type Structure = {
  name: string;
  address: string | null;
  phone: string | null;
  header_text: string | null;
};

export default function HistoriqueExamensClient({
  rows,
  structure,
  logoUrl,
}: {
  rows: ExamenRow[];
  structure: Structure | null;
  logoUrl: string | null;
}) {
  const [selected, setSelected] = useState<ExamenRow | null>(null);
  const [format, setFormat] = useState<ExamPaperFormat>("A4");

  function paperProps(row: ExamenRow) {
    const { prenoms, nom } = splitPatientName(row.patient_name);
    const lines: ExamPaperLine[] = [...(row.items ?? [])]
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((item, i) => ({ id: String(item.sort_order ?? i), label: item.label }));
    return {
      logoUrl,
      structure,
      today: new Date(row.created_at).toLocaleDateString("fr-FR"),
      number: row.number,
      patientPrenoms: prenoms,
      patientNom: nom,
      age: row.patient_age ?? "",
      lines,
      format,
    };
  }

  return (
    <>
      {selected ? <ExamPrintStyles format={format} /> : null}

      {rows.length === 0 ? (
        <div className="card p-10 text-center text-sm text-muted">Aucun examen trouvé.</div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-left text-[11px] font-bold uppercase tracking-[1px] text-muted">
                <th className="px-3 py-3">Date</th>
                <th className="px-3 py-3">N°</th>
                <th className="px-3 py-3">Patient</th>
                <th className="px-3 py-3">Âge</th>
                <th className="px-3 py-3">Examens</th>
                <th className="px-3 py-3">Statut</th>
                <th className="px-3 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-border last:border-0">
                  <td className="whitespace-nowrap px-3 py-3 text-ink">
                    {new Date(row.created_at).toLocaleDateString("fr-FR")}
                    <span className="ml-1 text-xs text-muted">
                      {new Date(row.created_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 font-bold text-ink">{row.number}</td>
                  <td className="px-3 py-3 font-semibold text-ink">{row.patient_name}</td>
                  <td className="px-3 py-3 text-muted">{row.patient_age || "—"}</td>
                  <td className="px-3 py-3 text-muted">{row.items?.length ?? 0}</td>
                  <td className="px-3 py-3">
                    <span className={row.status === "annule" ? "text-danger" : "text-accent"}>
                      {row.status === "annule" ? "Annulée" : "Valide"}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setSelected(row)}
                      className="btn-secondary"
                      style={{ height: 34, padding: "0 14px", borderRadius: 10, fontSize: 12, width: "auto" }}
                    >
                      Voir / Réimprimer
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(11,31,42,0.6)" }}
          onClick={() => setSelected(null)}
        >
          <div
            className="relative w-full max-w-[520px] overflow-auto rounded-[20px] bg-white p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            style={{ maxHeight: "90vh" }}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="text-sm font-extrabold text-ink">Aperçu de l&apos;examen</span>
              <div className="flex items-center gap-2">
                {(["A4", "A5"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setFormat(value)}
                    aria-pressed={format === value}
                    className="rounded-full border-[1.5px] px-2.5 py-1 text-[11px] font-bold"
                    style={{
                      borderColor: format === value ? "#0B7A6B" : "#D5E0E6",
                      background: format === value ? "#DFF3EF" : "#fff",
                      color: format === value ? "#0B5F54" : "#0B1F2A",
                    }}
                  >
                    {value}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="btn-secondary"
                  style={{ height: 32, padding: "0 12px", borderRadius: 10, fontSize: 12, width: "auto" }}
                >
                  Fermer
                </button>
              </div>
            </div>
            <div className="flex justify-center">
              <ExamPaper {...paperProps(selected)} />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="go"
                style={{ height: 42, padding: "0 18px", borderRadius: 12, fontSize: 13, width: "auto" }}
              >
                Réimprimer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Seul le document part à l'impression : la fenêtre d'aperçu est masquée. */}
      {selected ? (
        <div className="hidden print:block">
          <ExamPaper {...paperProps(selected)} />
        </div>
      ) : null}
    </>
  );
}
