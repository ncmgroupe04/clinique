"use client";

import { useEffect, useState } from "react";
import { createPrescriptionAction } from "@/app/actions/prescriptions";
import { groupDictatedMedications, medicationSearchTerm, parseDictatedMedication, pickBestMedication } from "@/lib/medication-dictation";
import { useDictation } from "@/lib/use-dictation";
import PrescriptionPaper, { PrescriptionPrintStyles, splitPatientName } from "./prescription-paper";

type Med = { id: string; dci: string; brand: string | null; class: string; form: string; dosage: string | null };
type Line = { key: string; label: string; dose: string; duration: string; quantity: string; medicationId: string | null };

const POSOLOGIES = ["1×3/jour", "2×3/jour", "1×2/jour", "2×2/jour", "1×1/jour"];
const MORE_POSOLOGIES = [
  "1×4/jour",
  "3×3/jour",
  "3×2/jour",
  "1 cp le matin",
  "1 cp le soir",
  "1 cp matin et soir",
  "1 sachet ×3/jour",
  "1 ampoule/jour",
  "1 injection/jour",
  "1 goutte ×3/jour",
  "1 cuillère ×3/jour",
  "1 suppositoire/jour",
  "Selon besoin",
];
const DOSE_OPTIONS = [...POSOLOGIES, ...MORE_POSOLOGIES];
const DURATION_SHORT = ["3", "5", "7"];
const DURATION_OPTIONS = ["3", "5", "7", "10", "15", "30", "60"];
const CATEGORIES = [
  { value: "", label: "Toutes" },
  { value: "douleur", label: "Douleur / Fièvre" },
  { value: "antibiotiques", label: "Antibiotiques" },
  { value: "paludisme", label: "Paludisme" },
  { value: "cardio", label: "Cœur / HTA" },
  { value: "digestif", label: "Digestif" },
  { value: "respiratoire", label: "Respiratoire" },
  { value: "enfant", label: "Enfant" },
  { value: "grossesse", label: "Grossesse" },
  { value: "dermato", label: "Dermatologie" },
  { value: "dentiste", label: "Dentiste" },
];
const MORE_CATEGORIES = [
  { value: "fievre", label: "Fièvre" },
  { value: "ophtalmo", label: "Ophtalmologie" },
  { value: "orl", label: "ORL" },
  { value: "vih", label: "VIH / IST" },
  { value: "tuberculose", label: "Tuberculose" },
  { value: "lepre", label: "Lèpre" },
  { value: "parasitoses", label: "Parasitoses" },
  { value: "vitamines", label: "Vitamines / Carences" },
  { value: "urologie", label: "Urologie" },
  { value: "rhumatologie", label: "Rhumatologie" },
  { value: "neurologie", label: "Neurologie" },
  { value: "psychiatric", label: "Psychiatrie" },
  { value: "oncologie", label: "Oncologie" },
  { value: "endocrino", label: "Endocrinologie" },
  { value: "hematologie", label: "Hématologie" },
  { value: "vaccins", label: "Vaccins" },
  { value: "urgences", label: "Urgences" },
  { value: "contraception", label: "Contraception" },
  { value: "homeopathie", label: "Homéopathie" },
];

type Structure = { name: string; address: string | null; phone: string | null; header_text: string | null };

const medLabel = (m: Med) =>
  `${m.dci}${m.dosage ? " " + m.dosage : ""}${m.form && m.form !== "—" ? " · " + m.form : ""}`;

export default function OrdonnancesClient({ alternatives, structure, logoUrl }: { alternatives: Record<string, string[]>; structure: Structure | null; logoUrl: string | null }) {
  const [patient, setPatient] = useState("");
  const [age, setAge] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [showMore, setShowMore] = useState(false);
  const [suggestions, setSuggestions] = useState<Med[]>([]);
  const [loading, setLoading] = useState(false);
  const [posology, setPosology] = useState("1×3/jour");
  const [duration, setDuration] = useState("5");
  const [quantity, setQuantity] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [number, setNumber] = useState("—");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    const q = query.trim();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!q && !category) { setSuggestions([]); setLoading(false); return; }
    let alive = true;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const params = new URLSearchParams();
        if (q) params.set("q", q);
        if (category) params.set("category", category);
        const res = await fetch(`/api/medicaments?${params.toString()}`, { cache: "no-store" });
        const json = await res.json();
        if (alive) setSuggestions(json.medications ?? []);
      } catch { if (alive) setSuggestions([]); }
      finally { if (alive) setLoading(false); }
    }, 150);
    return () => { alive = false; clearTimeout(t); };
  }, [query, category]);

  const today = new Date().toLocaleDateString("fr-FR");
  const { prenoms: patientPrenoms, nom: patientNom } = splitPatientName(patient);
  const visibleCategories = showMore ? [...CATEGORIES, ...MORE_CATEGORIES] : CATEGORIES;
  const canAdd = Boolean(query.trim() || suggestions[0]);

  function addLine(label: string, medicationId: string | null = null) {
    if (!label) return;
    setLines((prev) => [...prev, { key: crypto.randomUUID(), label, dose: posology.trim() || "Posologie à préciser", duration: `${duration} jours`, quantity, medicationId }]);
    setQuery("");
    setSuggestions([]);
  }

  function addFirst() {
    if (suggestions[0]) addLine(medLabel(suggestions[0]), suggestions[0].id);
    else if (query.trim()) addLine(query.trim());
  }

  function updateLine(key: string, patch: Partial<Line>) {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }

  /**
   * Médicaments dictés : un médicament par segment (« paracétamol, amoxicilline »).
   * Le nom est rapproché de la base locale ; la posologie, la durée et la
   * quantité dictées sont reprises, sinon les valeurs choisies à l'écran.
   */
  async function addDictated(text: string) {
    for (const segment of groupDictatedMedications(text)) {
      const parsed = parseDictatedMedication(segment);
      if (!parsed.name) continue;

      let match: Med | null = null;
      const searchTerms = Array.from(new Set([medicationSearchTerm(parsed.name), parsed.name.split(/\s+/)[0]]));
      for (const term of searchTerms) {
        if (match) break;
        try {
          const res = await fetch(`/api/medicaments?q=${encodeURIComponent(term)}`, { cache: "no-store" });
          if (res.ok) {
            const json = await res.json();
            match = pickBestMedication(parsed.name, (json.medications ?? []) as Med[]);
          }
        } catch {
          // Base injoignable : la ligne est ajoutée librement, modifiable ensuite.
        }
      }

      const label = match ? medLabel(match) : parsed.name;
      const line: Line = {
        key: crypto.randomUUID(),
        label,
        dose: parsed.dose ?? (posology.trim() || "Posologie à préciser"),
        duration: parsed.duration ?? `${duration} jours`,
        quantity: parsed.quantity ?? quantity,
        medicationId: match?.id ?? null,
      };
      setLines((prev) =>
        prev.some((l) => l.label.toLocaleLowerCase("fr") === label.toLocaleLowerCase("fr")) ? prev : [...prev, line],
      );
    }
  }

  const { listening, interim, micError, toggle: toggleDictation, stop: stopDictation } = useDictation(addDictated);

  function reset() {
    stopDictation();
    setPatient(""); setAge(""); setQuery(""); setCategory(""); setPosology("1×3/jour");
    setDuration("5"); setQuantity(""); setLines([]); setNumber("—"); setError("");
  }

  async function handlePrint() {
    if (!patient.trim() || !age.trim()) {
      setError("Renseignez le nom et prénom ainsi que l'âge du patient.");
      return;
    }
    if (lines.length === 0 || saving) return;
    setSaving(true);
    setError("");
    try {
      const { reference } = await createPrescriptionAction(
        patient.trim(),
        age.trim(),
        lines.map((l) => ({
          label: l.label,
          dose: l.dose,
          duration: l.duration,
          quantity: l.quantity,
          medicationId: l.medicationId,
        })),
      );

      setNumber(reference);
      // Laisse React afficher le numéro avant d'ouvrir la fenêtre d'impression.
      requestAnimationFrame(() => window.print());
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
    lines: lines.map((l) => ({ id: l.key, label: l.label, dose: l.dose, duration: l.duration, quantity: l.quantity })),
  };

  return (
    <>
      <PrescriptionPrintStyles />

      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        {/* ---------------- Formulaire ---------------- */}
        <section className="card flex min-w-0 flex-1 flex-col gap-[18px]" style={{ padding: 22 }}>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="min-w-0 flex-1">
              <label className="lbl" htmlFor="ordo-patient">Prénoms et Nom</label>
              <input id="ordo-patient" className="in" value={patient} onChange={(e) => setPatient(e.target.value)} placeholder="Patient" autoComplete="off" required />
            </div>
            <div className="w-full shrink-0 sm:w-[110px]">
              <label className="lbl" htmlFor="ordo-age">Âge</label>
              <input id="ordo-age" className="in" value={age} onChange={(e) => setAge(e.target.value)} placeholder="34 ans" inputMode="numeric" required />
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-baseline justify-between gap-3">
              <span className="lbl" style={{ marginBottom: 0 }}>Catégorie</span>
              <span className="text-[11px] font-semibold text-[#8CA1AC]">Filtre rapide du catalogue</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {visibleCategories.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => { setCategory(c.value); setQuery(""); }}
                  className="shrink-0 whitespace-nowrap rounded-full border-[1.5px] px-[13px] py-[7px] text-[13px] font-bold transition-colors"
                  style={{
                    borderColor: category === c.value ? "#0B7A6B" : "#D5E0E6",
                    background: category === c.value ? "#DFF3EF" : "#fff",
                    color: category === c.value ? "#0B5F54" : "#0B1F2A",
                  }}
                >
                  {c.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowMore((v) => !v)}
                className="shrink-0 whitespace-nowrap rounded-full bg-[#2F7FB5] px-[14px] py-[7px] text-[13px] font-bold text-white transition-colors hover:bg-[#26699a]"
                aria-expanded={showMore}
              >
                {showMore ? "Moins de spécialités" : "+ Autres spécialités"}
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_auto_96px_auto_auto]">
            <div className="min-w-0">
              <label className="lbl" htmlFor="ordo-med">Médicament</label>
              <input
                id="ordo-med"
                className="in"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addFirst(); } }}
                placeholder="Tapez 3 lettres…"
                style={{ borderColor: "#0B7A6B" }}
                autoComplete="off"
              />
            </div>

            <div>
              <span className="lbl">Durée (jours)</span>
              <div className="flex h-[52px] overflow-hidden rounded-[14px] border-[1.5px] border-[#D5E0E6] bg-white">
                {DURATION_SHORT.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDuration(d)}
                    aria-pressed={duration === d}
                    className="w-9 border-r border-[#E2EAEF] text-[14px] font-bold transition-colors last:border-r-0"
                    style={{ background: duration === d ? "#DFF3EF" : "#fff", color: duration === d ? "#0B5F54" : "#4B5F6B" }}
                  >
                    {d}
                  </button>
                ))}
                <select
                  value={DURATION_SHORT.includes(duration) ? "" : duration}
                  onChange={(e) => { if (e.target.value) setDuration(e.target.value); }}
                  className="h-full w-[46px] cursor-pointer bg-white px-1 text-[14px] font-bold text-[#0B1F2A] outline-none"
                  aria-label="Autre durée"
                  style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%230b1f2a' stroke-width='3'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E\")", backgroundRepeat: "no-repeat", backgroundPosition: "right 6px center", appearance: "none" }}
                >
                  <option value="">…</option>
                  {DURATION_OPTIONS.filter((d) => !DURATION_SHORT.includes(d)).map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="lbl" htmlFor="ordo-qty">Quantité</label>
              <input id="ordo-qty" className="in" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="—" inputMode="numeric" />
            </div>

            <div className="flex items-end">
              <button
                type="button"
                onClick={addFirst}
                disabled={!canAdd}
                className="go whitespace-nowrap disabled:cursor-not-allowed"
                style={{ height: 52, width: "100%", padding: "0 20px", fontSize: 14, opacity: canAdd ? 1 : 0.55 }}
              >
                Ajouter à l&apos;ordonnance
              </button>
            </div>

            <div className="flex items-end">
              <button
                type="button"
                onClick={toggleDictation}
                aria-pressed={listening}
                title="Dicter le médicament et sa posologie"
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
              Micro actif : dictez les médicaments, chacun sera ajouté comme ligne avec sa posologie. Dites « virgule » entre deux médicaments.
            </p>
          ) : null}

          {(suggestions.length > 0 || loading || (query.trim() && !loading)) && (
            <div className="overflow-hidden rounded-[14px] border border-[#E2EAEF] bg-white text-[14px]">
              {loading && suggestions.length === 0 ? (
                <p className="px-4 py-3 text-sm font-semibold text-[#8CA1AC]">Recherche…</p>
              ) : null}

              {suggestions.length > 0 ? (
                <div className="max-h-[236px] overflow-y-auto">
                  {suggestions.slice(0, 12).map((m, i) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => addLine(medLabel(m), m.id)}
                      className="flex w-full items-center gap-3 border-t border-[#EEF3F6] px-4 py-2.5 text-left first:border-t-0 hover:bg-[#F2FAF8]"
                      style={{ background: i === 0 ? "#DFF3EF" : "#fff" }}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-bold text-[#0B1F2A]" style={{ color: i === 0 ? "#0B5F54" : "#0B1F2A" }}>
                          {m.dci}{m.dosage ? <span className="font-semibold text-[#0B7A6B]"> {m.dosage}</span> : null}
                        </span>
                        <span className="block truncate text-[11.5px] font-medium text-[#7A909C]">
                          {m.form && m.form !== "—" ? m.form : m.class && m.class !== "AMM" ? m.class : "Médicament"}
                          {alternatives[m.id]?.length ? ` · Alt. : ${alternatives[m.id].join(", ")}` : ""}
                        </span>
                      </span>
                      <span className="shrink-0 text-[11px] font-bold text-[#8CA1AC]">{i === 0 ? "Entrée ↵" : ""}</span>
                    </button>
                  ))}
                </div>
              ) : null}

              {!loading && query.trim() && suggestions.length === 0 ? (
                <button
                  type="button"
                  onClick={() => addLine(query.trim())}
                  className="block w-full px-4 py-3 text-left text-sm font-semibold text-[#0B7A6B] hover:bg-[#F2FAF8]"
                >
                  Pas dans la liste ? Ajouter «&nbsp;{query.trim()}&nbsp;» librement.
                </button>
              ) : null}
            </div>
          )}

          <div>
            <div className="mb-1 flex items-center justify-between gap-3">
              <span className="lbl" style={{ marginBottom: 0 }}>Liste de prescription</span>
              <span className="rounded-full bg-[#F2F5F7] px-2.5 py-1 text-[11px] font-bold text-[#4B5F6B]">
                {lines.length} {lines.length > 1 ? "lignes" : "ligne"}
              </span>
            </div>
            <div className="overflow-hidden rounded-[14px] border border-[#E2EAEF]">
              {lines.length === 0 ? (
                <div className="px-4 py-6 text-center">
                  <p className="text-sm font-semibold text-[#8CA1AC]">Aucune ligne ajoutée.</p>
                  <p className="mt-1 text-[12px] text-[#A9BAC3]">Choisissez une catégorie, tapez ou dictez le nom d&apos;un médicament.</p>
                </div>
              ) : (
                <div>
                  {lines.map((l, i) => (
                    <div key={l.key} className="flex items-center gap-3 border-b border-[#EEF3F6] px-4 py-2.5 last:border-b-0">
                      <span className="w-4 shrink-0 text-[13px] font-bold text-[#A0B2BC]">{i + 1}.</span>
                      <div className="min-w-0 flex-1">
                        <input
                          value={l.label}
                          onChange={(e) => updateLine(l.key, { label: e.target.value })}
                          className="w-full truncate rounded-md border border-transparent bg-transparent px-1 py-0.5 text-[13.5px] font-bold text-[#0B1F2A] outline-none focus:border-[#0B7A6B] focus:bg-white"
                          aria-label={`Médicament ligne ${i + 1}`}
                        />
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {l.dose === "" ? (
                            <input
                              autoFocus
                              value={l.dose}
                              onChange={(e) => updateLine(l.key, { dose: e.target.value })}
                              onBlur={() => { if (!l.dose.trim()) updateLine(l.key, { dose: POSOLOGIES[0] }); }}
                              placeholder="Posologie"
                              className="w-[150px] rounded-md border border-[#0B7A6B] bg-white px-1.5 py-0.5 text-[11.5px] font-semibold text-[#0B1F2A] outline-none"
                              aria-label={`Posologie libre ligne ${i + 1}`}
                            />
                          ) : (
                            <select
                              value={l.dose}
                              onChange={(e) => updateLine(l.key, { dose: e.target.value === "__custom__" ? "" : e.target.value })}
                              className="max-w-[210px] cursor-pointer rounded-md border border-transparent bg-[#F2F5F7] px-1.5 py-0.5 text-[11.5px] font-semibold text-[#4B5F6B] outline-none focus:border-[#0B7A6B] focus:bg-white"
                              aria-label={`Posologie ligne ${i + 1}`}
                            >
                              {!DOSE_OPTIONS.includes(l.dose) ? <option value={l.dose}>{l.dose}</option> : null}
                              {DOSE_OPTIONS.map((p) => (
                                <option key={p} value={p}>{p}</option>
                              ))}
                              <option value="__custom__">Autre…</option>
                            </select>
                          )}
                          <select
                            value={l.duration}
                            onChange={(e) => updateLine(l.key, { duration: e.target.value })}
                            className="cursor-pointer rounded-md border border-transparent bg-[#F2F5F7] px-1.5 py-0.5 text-[11.5px] font-semibold text-[#4B5F6B] outline-none focus:border-[#0B7A6B] focus:bg-white"
                            aria-label={`Durée ligne ${i + 1}`}
                          >
                            {DURATION_OPTIONS.map((d) => (
                              <option key={d} value={`${d} jours`}>{d} jours</option>
                            ))}
                            {!DURATION_OPTIONS.includes(l.duration.replace(" jours", "")) ? (
                              <option value={l.duration}>{l.duration}</option>
                            ) : null}
                          </select>
                          <label className="flex items-center gap-1 rounded-md bg-[#DFF3EF] px-1.5 py-0.5 text-[11.5px] font-bold text-[#0B5F54]">
                            Qté
                            <input
                              value={l.quantity}
                              onChange={(e) => updateLine(l.key, { quantity: e.target.value })}
                              placeholder="—"
                              inputMode="numeric"
                              className="w-10 bg-transparent text-[11.5px] font-bold text-[#0B5F54] outline-none placeholder:text-[#0B5F54]/50"
                              aria-label={`Quantité ligne ${i + 1}`}
                            />
                          </label>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setLines((prev) => prev.filter((x) => x.key !== l.key))}
                        aria-label={`Retirer la ligne ${i + 1}`}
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
              <span className="lbl" style={{ marginBottom: 0 }}>Posologie</span>
              <span className="text-[11px] font-semibold text-[#8CA1AC]">Appliquée aux prochaines lignes</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {POSOLOGIES.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPosology(p)}
                  aria-pressed={posology === p}
                  className="shrink-0 whitespace-nowrap rounded-full border-[1.5px] px-[14px] py-[7px] text-[13px] font-bold transition-colors"
                  style={{
                    borderColor: posology === p ? "#0B7A6B" : "#D5E0E6",
                    background: posology === p ? "#DFF3EF" : "#fff",
                    color: posology === p ? "#0B5F54" : "#0B1F2A",
                  }}
                >
                  {p}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setPosology("")}
                aria-pressed={!POSOLOGIES.includes(posology)}
                className="shrink-0 whitespace-nowrap rounded-full border-[1.5px] px-[14px] py-[7px] text-[13px] font-bold transition-colors"
                style={{
                  borderColor: !POSOLOGIES.includes(posology) ? "#0B7A6B" : "#D5E0E6",
                  background: !POSOLOGIES.includes(posology) ? "#DFF3EF" : "#fff",
                  color: !POSOLOGIES.includes(posology) ? "#0B5F54" : "#0B1F2A",
                }}
              >
                Autre
              </button>
            </div>
            {!POSOLOGIES.includes(posology) ? (
              <input
                autoFocus
                value={posology}
                onChange={(e) => setPosology(e.target.value)}
                placeholder="Saisir la posologie (ex. 1 cp le soir)"
                className="in mt-2"
                style={{ height: 44 }}
                aria-label="Posologie personnalisée"
              />
            ) : null}
          </div>
        </section>

        {/* ---------------- Aperçu A5 ---------------- */}
        <div className="mx-auto flex w-full max-w-[440px] flex-col gap-3 lg:mx-0 lg:w-[440px] lg:shrink-0 lg:max-w-none">
          <div className="no-print flex items-center justify-between px-1 lg:hidden">
            <span className="text-[11px] font-bold uppercase tracking-[1.6px] text-[#8CA1AC]">Aperçu avant impression</span>
            <span className="rounded-full bg-[#DFF3EF] px-2.5 py-1 text-[10px] font-extrabold tracking-[1px] text-[#0B5F54]">A5</span>
          </div>

          <PrescriptionPaper {...paperProps} />

          <div className="no-print flex gap-2">
            <button
              type="button"
              onClick={handlePrint}
              disabled={lines.length === 0 || saving}
              className="go flex-[2]"
              style={{ height: 54, opacity: lines.length === 0 ? 0.55 : 1 }}
            >
              {saving ? "Enregistrement…" : "Imprimer l'ordonnance"}
            </button>
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              disabled={lines.length === 0}
              className="btn-secondary flex-1"
              style={{ height: 54, opacity: lines.length === 0 ? 0.55 : 1, borderRadius: 16, fontSize: 13, fontWeight: 700 }}
            >
              Aperçu
            </button>
          </div>
          {error && (
            <p className="no-print text-center text-sm font-semibold text-danger">{error}</p>
          )}
          <button
            type="button"
            onClick={reset}
            className="no-print w-full rounded-[16px] border-[1.5px] border-[#D5E0E6] bg-white py-3 text-[13.5px] font-bold text-[#0B1F2A] transition-colors hover:border-[#B9CBD3] hover:bg-[#F7FAFB]"
          >
            Réinitialiser
          </button>
        </div>
      </div>
      {previewOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(11,31,42,0.6)" }}
          onClick={() => setPreviewOpen(false)}
        >
          <div
            className="relative w-full max-w-[520px] overflow-auto rounded-[20px] bg-white p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            style={{ maxHeight: "90vh" }}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-extrabold text-ink">Aperçu de l&apos;ordonnance</span>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="btn-secondary"
                style={{ height: 32, padding: "0 12px", borderRadius: 10, fontSize: 12, width: "auto" }}
              >
                Fermer
              </button>
            </div>
            <div className="flex justify-center">
              <PrescriptionPaper {...paperProps} />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => { setPreviewOpen(false); handlePrint(); }}
                disabled={saving}
                className="go"
                style={{ height: 42, padding: "0 18px", borderRadius: 12, fontSize: 13, width: "auto" }}
              >
                {saving ? "Enregistrement…" : "Imprimer"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
