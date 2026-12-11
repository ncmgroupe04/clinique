"use client";

import { useRef, useState } from "react";
import { createExamRequestAction } from "@/app/actions/exams";
import { splitDictatedExams } from "@/lib/exam-dictation";
import { useDictation } from "@/lib/use-dictation";
import ExamPaper, {
  ExamPrintStyles,
  splitPatientName,
  type ExamPaperFormat,
} from "./examen-paper";

type Line = { key: string; label: string };

type Structure = { name: string; address: string | null; phone: string | null; header_text: string | null };

export default function ExamensClient({ structure, logoUrl }: { structure: Structure | null; logoUrl: string | null }) {
  const [patient, setPatient] = useState("");
  const [age, setAge] = useState("");
  const [examInput, setExamInput] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [format, setFormat] = useState<ExamPaperFormat>("A4");
  const [number, setNumber] = useState("—");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  // Même saisie déjà enregistrée : on rouvre l'aperçu sans créer de doublon.
  const savedRef = useRef<{ key: string; reference: string } | null>(null);

  const today = new Date().toLocaleDateString("fr-FR");
  const { prenoms: patientPrenoms, nom: patientNom } = splitPatientName(patient);

  function addLine(label: string) {
    const clean = label.trim();
    if (!clean) return;
    setLines((prev) => {
      if (prev.some((line) => line.label.toLocaleLowerCase("fr") === clean.toLocaleLowerCase("fr"))) return prev;
      return [...prev, { key: crypto.randomUUID(), label: clean }];
    });
    setExamInput("");
  }

  function addDictated(text: string) {
    const parts = splitDictatedExams(text);
    if (parts.length === 0) return;
    setLines((prev) => {
      const seen = new Set(prev.map((line) => line.label.toLocaleLowerCase("fr")));
      const next = [...prev];
      for (const part of parts) {
        const key = part.toLocaleLowerCase("fr");
        if (seen.has(key)) continue;
        seen.add(key);
        next.push({ key: crypto.randomUUID(), label: part });
      }
      return next;
    });
  }

  const { listening, interim, micError, toggle: toggleDictation, stop: stopDictation, setMicError } =
    useDictation(addDictated);

  function reset() {
    stopDictation();
    setPatient("");
    setAge("");
    setExamInput("");
    setLines([]);
    setNumber("—");
    setError("");
    setMicError("");
    setPreviewOpen(false);
    savedRef.current = null;
  }

  /**
   * Enregistre la demande puis ouvre l'aperçu : le médecin relit le document
   * définitif (avec son numéro) avant de lancer l'impression.
   */
  async function openPreview() {
    if (!patient.trim()) {
      setError("Renseignez le nom et prénom du patient.");
      return;
    }
    if (lines.length === 0 || saving) return;

    const key = JSON.stringify([patient.trim(), age.trim(), lines.map((line) => line.label)]);
    if (savedRef.current?.key === key) {
      setNumber(savedRef.current.reference);
      setPreviewOpen(true);
      return;
    }

    setSaving(true);
    setError("");
    try {
      const { reference } = await createExamRequestAction(
        patient.trim(),
        age.trim(),
        lines.map((line) => ({ label: line.label })),
      );
      savedRef.current = { key, reference };
      setNumber(reference);
      setPreviewOpen(true);
    } catch {
      setError("Enregistrement impossible. Réessayez.");
    } finally {
      setSaving(false);
    }
  }

  const paperProps = {
    logoUrl,
    structure,
    today,
    number,
    patientPrenoms,
    patientNom,
    age: age.trim(),
    lines: lines.map((line) => ({ id: line.key, label: line.label })),
    format,
  };

  return (
    <>
      <ExamPrintStyles format={format} />

      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        {/* ---------------- Formulaire ---------------- */}
        <section className="card flex min-w-0 flex-1 flex-col gap-[18px]" style={{ padding: 22 }}>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="min-w-0 flex-1">
              <label className="lbl" htmlFor="examen-patient">Prénoms et Nom</label>
              <input id="examen-patient" className="in" value={patient} onChange={(e) => setPatient(e.target.value)} placeholder="Patient" autoComplete="off" required />
            </div>
            <div className="w-full shrink-0 sm:w-[110px]">
              <label className="lbl" htmlFor="examen-age">Âge</label>
              <input id="examen-age" className="in" value={age} onChange={(e) => setAge(e.target.value)} placeholder="34 ans" inputMode="numeric" />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
            <div className="min-w-0">
              <label className="lbl" htmlFor="examen-label">Examen</label>
              <input
                id="examen-label"
                className="in"
                value={examInput}
                onChange={(e) => setExamInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addLine(examInput); } }}
                placeholder="NFS, glycémie, radio thorax…"
                style={{ borderColor: "#0B7A6B" }}
                autoComplete="off"
              />
            </div>

            <div className="flex items-end">
              <button
                type="button"
                onClick={() => addLine(examInput)}
                disabled={!examInput.trim()}
                className="go whitespace-nowrap disabled:cursor-not-allowed"
                style={{ height: 52, padding: "0 18px", fontSize: 14, opacity: examInput.trim() ? 1 : 0.55 }}
              >
                Ajouter
              </button>
            </div>

            <div className="flex items-end">
              <button
                type="button"
                onClick={toggleDictation}
                aria-pressed={listening}
                title="Dicter les examens au microphone"
                className="flex h-[52px] items-center justify-center gap-2 whitespace-nowrap rounded-[14px] border-[1.5px] px-4 text-[13.5px] font-bold transition-colors"
                style={{
                  borderColor: listening ? "#B42318" : "#D5E0E6",
                  background: listening ? "#FDE8E8" : "#fff",
                  color: listening ? "#B42318" : "#0B1F2A",
                }}
              >
                {listening ? (
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#B42318] opacity-60" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#B42318]" />
                  </span>
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    <rect x="9" y="2" width="6" height="12" rx="3" />
                    <path d="M5 10a7 7 0 0 0 14 0M12 17v4M8 21h8" />
                  </svg>
                )}
                {listening ? "Arrêter" : "Dicter"}
              </button>
            </div>
          </div>

          {micError ? <p className="text-sm font-semibold text-danger">{micError}</p> : null}
          {interim ? <p className="text-sm italic text-muted">« {interim} »</p> : null}
          {listening ? (
            <p className="text-sm font-semibold text-[#0B5F54]">
              Micro actif : dictez les examens, chacun sera ajouté comme ligne. Dites « virgule » entre deux examens.
            </p>
          ) : null}

          <div>
            <div className="mb-1 flex items-center justify-between gap-3">
              <span className="lbl" style={{ marginBottom: 0 }}>Examens demandés</span>
              <span className="rounded-full bg-[#F2F5F7] px-2.5 py-1 text-[11px] font-bold text-[#4B5F6B]">
                {lines.length} {lines.length > 1 ? "examens" : "examen"}
              </span>
            </div>
            <div className="overflow-hidden rounded-[14px] border border-[#E2EAEF]">
              {lines.length === 0 ? (
                <div className="px-4 py-6 text-center">
                  <p className="text-sm font-semibold text-[#8CA1AC]">Aucun examen ajouté.</p>
                  <p className="mt-1 text-[12px] text-[#A9BAC3]">Tapez un examen ou dictez-le au microphone.</p>
                </div>
              ) : (
                <div>
                  {lines.map((line, i) => (
                    <div key={line.key} className="flex items-center gap-3 border-b border-[#EEF3F6] px-4 py-2.5 last:border-b-0">
                      <span className="w-4 shrink-0 text-[13px] font-bold text-[#A0B2BC]">{i + 1}.</span>
                      <input
                        value={line.label}
                        onChange={(e) => setLines((prev) => prev.map((l) => (l.key === line.key ? { ...l, label: e.target.value } : l)))}
                        className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1 py-0.5 text-[13.5px] font-bold text-[#0B1F2A] outline-none focus:border-[#0B7A6B] focus:bg-white"
                        aria-label={`Examen ${i + 1}`}
                      />
                      <button
                        type="button"
                        onClick={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                        aria-label={`Retirer l'examen ${i + 1}`}
                        className="no-print flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F2F5F7] text-[#7A909C] transition-colors hover:bg-[#FDE8E8] hover:text-[#B42318]"
                      >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                          <path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v5M14 11v5" />
                        </svg>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-baseline justify-between gap-3">
              <span className="lbl" style={{ marginBottom: 0 }}>Format d&apos;impression</span>
              <span className="text-[11px] font-semibold text-[#8CA1AC]">Portrait uniquement</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {(["A4", "A6"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setFormat(value)}
                  aria-pressed={format === value}
                  className="shrink-0 whitespace-nowrap rounded-full border-[1.5px] px-[16px] py-[8px] text-[13px] font-bold transition-colors"
                  style={{
                    borderColor: format === value ? "#0B7A6B" : "#D5E0E6",
                    background: format === value ? "#DFF3EF" : "#fff",
                    color: format === value ? "#0B5F54" : "#0B1F2A",
                  }}
                >
                  {value} portrait
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* ---------------- Aperçu ---------------- */}
        <div className="no-print mx-auto flex w-full max-w-[440px] flex-col gap-3 lg:mx-0 lg:w-[440px] lg:shrink-0 lg:max-w-none">
          <div className="no-print flex items-center justify-between px-1">
            <span className="text-[11px] font-bold uppercase tracking-[1.6px] text-[#8CA1AC]">Aperçu avant impression</span>
            <span className="rounded-full bg-[#DFF3EF] px-2.5 py-1 text-[10px] font-extrabold tracking-[1px] text-[#0B5F54]">{format}</span>
          </div>

          <ExamPaper {...paperProps} />

          <div className="no-print flex gap-2">
            <button
              type="button"
              onClick={openPreview}
              disabled={lines.length === 0 || saving}
              className="go flex-[2]"
              style={{ height: 54, opacity: lines.length === 0 ? 0.55 : 1 }}
            >
              {saving ? "Enregistrement…" : "Aperçu et impression"}
            </button>
            <button
              type="button"
              onClick={reset}
              className="btn-secondary flex-1"
              style={{ height: 54, borderRadius: 16, fontSize: 13, fontWeight: 700 }}
            >
              Réinitialiser
            </button>
          </div>
          {error && <p className="no-print text-center text-sm font-semibold text-danger">{error}</p>}
        </div>
      </div>

      {/* ---------------- Aperçu avant impression ---------------- */}
      {previewOpen ? (
        <div
          className="no-print fixed inset-0 z-50 overflow-y-auto p-3 sm:p-6"
          style={{ background: "rgba(11,31,42,0.62)" }}
          onClick={() => setPreviewOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Aperçu de l'examen avant impression"
            className="relative mx-auto my-2 w-full max-w-[560px] rounded-[20px] bg-white p-4 shadow-2xl sm:p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[15px] font-extrabold text-ink">Aperçu de l&apos;examen</p>
                <p className="text-[11.5px] text-muted">Relisez le document avant de l&apos;imprimer.</p>
              </div>
              <div className="flex items-center gap-1.5">
                {(["A4", "A6"] as const).map((value) => (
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
                    {value} portrait
                  </button>
                ))}
              </div>
            </div>

            <div className="flex max-h-[62vh] justify-center overflow-y-auto rounded-[14px] border border-[#E2EAEF] bg-[#F7FAFB] p-3">
              <ExamPaper {...paperProps} />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-[#F2F5F7] px-3 py-1 text-[11px] font-bold text-[#4B5F6B]">
                Enregistré · N° {number}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  className="btn-secondary"
                  style={{ height: 42, borderRadius: 12, fontSize: 13 }}
                >
                  Fermer
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="go"
                  style={{ height: 42, padding: "0 20px", borderRadius: 12, fontSize: 13, width: "auto" }}
                >
                  Lancer l&apos;impression
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Seul le document part à l'impression : l'aperçu est masqué. */}
      {previewOpen ? (
        <div className="hidden print:block">
          <ExamPaper {...paperProps} />
        </div>
      ) : null}
    </>
  );
}
