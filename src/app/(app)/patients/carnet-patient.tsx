"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import DatePicker from "@/components/date-picker";
import SelectField from "@/components/select-field";
import {
  birthYearFromAge,
  carnetFieldsKey,
  CARNET_HEIGHT_MM,
  CARNET_MAX_APPOINTMENTS,
  CARNET_WIDTH_MM,
  firstConsultationDate,
  formatCarnetDate,
  splitPatientName,
  upcomingAppointmentsFor,
  type CarnetAppointment,
  type CarnetFields,
  type CarnetSavedEntry,
} from "@/lib/carnet";
import { saveCarnetAction } from "@/app/actions/carnets";
import CarnetPaper, { CarnetPrintStyles, type CarnetStructure } from "./carnet-paper";

export type CarnetPatientSource = {
  name: string;
  aliases: string[];
  age: string | null;
  documents: { date: string }[];
};

const MM_TO_PX = 96 / 25.4;

const RELATION_LABEL: Record<CarnetFields["relation"], string> = {
  pere: "père",
  mere: "mère",
  autre: "autre",
  "": "",
};

/** Réduit l'aperçu pour qu'il tienne dans la colonne, sans jamais l'agrandir. */
function useFitScale(widthMm: number) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => {
      const available = element.clientWidth;
      if (available > 0) setScale(Math.min(1, available / (widthMm * MM_TO_PX)));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [widthMm]);

  return { ref, scale };
}

function suggestFields(patient: CarnetPatientSource): CarnetFields {
  const parts = splitPatientName(patient.name);
  return {
    prenoms: parts.prenoms,
    nom: parts.nom,
    birthYear: birthYearFromAge(patient.age),
    guardian: "",
    relation: "",
    address: "",
    firstVisit: firstConsultationDate(patient.documents),
  };
}

function formatSavedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function CarnetPatient({
  patient,
  appointments,
  structure,
  logoUrl,
  savedCarnets = [],
  onClose,
}: {
  patient: CarnetPatientSource;
  appointments: CarnetAppointment[];
  structure: CarnetStructure | null;
  logoUrl: string | null;
  savedCarnets?: CarnetSavedEntry[];
  onClose: () => void;
}) {
  const router = useRouter();
  const latestSaved = savedCarnets[0] ?? null;
  const [editOpen, setEditOpen] = useState(false);
  const [fields, setFields] = useState<CarnetFields>(() => latestSaved?.fields ?? suggestFields(patient));
  const [lastSaved, setLastSaved] = useState<CarnetSavedEntry | null>(latestSaved);
  const [sessionEntries, setSessionEntries] = useState<CarnetSavedEntry[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [printNonce, setPrintNonce] = useState(0);
  const lastKeyRef = useRef(latestSaved ? carnetFieldsKey(latestSaved.fields) : "");
  const inFlightRef = useRef(false);

  const upcoming = upcomingAppointmentsFor(appointments, [patient.name, ...patient.aliases]);
  const { ref: stageRef, scale } = useFitScale(CARNET_WIDTH_MM);

  const history = useMemo(() => {
    const merged = new Map<string, CarnetSavedEntry>();
    for (const entry of [...sessionEntries, ...savedCarnets]) merged.set(entry.id, entry);
    return Array.from(merged.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [sessionEntries, savedCarnets]);

  // Deux personnes homonymes partagent la même clé de dossier (le nom) :
  // on avertit si les versions enregistrées portent des identités différentes.
  const identityVariants = useMemo(() => {
    const seen = new Set<string>();
    for (const entry of history) {
      const identity = [entry.fields.birthYear, entry.fields.guardian].filter(Boolean).join(" · ");
      if (identity) seen.add(identity);
    }
    return seen.size;
  }, [history]);

  // L'impression part après le rendu, pour que le pied de page affiche la
  // version qui vient d'être enregistrée.
  useEffect(() => {
    if (printNonce > 0) window.print();
  }, [printNonce]);

  function update(patch: Partial<CarnetFields>) {
    setFields((prev) => ({ ...prev, ...patch }));
    setInfo("");
    setError("");
  }

  async function save(): Promise<CarnetSavedEntry | null> {
    const key = carnetFieldsKey(fields);
    if (key === lastKeyRef.current && lastSaved) {
      // Contenu déjà enregistré : on ne crée pas de doublon, mais on le dit.
      setError("");
      setInfo("Cette version est déjà enregistrée dans le dossier du patient.");
      return lastSaved;
    }
    // Deux clics rapides (ou deux onglets d'un même composant) ne doivent pas
    // créer deux versions identiques : le verrou est posé avant l'attente.
    if (inFlightRef.current) return null;
    inFlightRef.current = true;

    setSaving(true);
    setError("");
    setInfo("");
    try {
      const saved = await saveCarnetAction(patient.name, fields);
      const entry: CarnetSavedEntry = {
        id: saved.id,
        createdAt: saved.createdAt,
        fields: { ...fields },
      };
      lastKeyRef.current = key;
      setLastSaved(entry);
      setSessionEntries((prev) => [entry, ...prev]);
      setInfo("Carnet enregistré dans le dossier du patient.");
      router.refresh();
      return entry;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Enregistrement impossible.");
      return null;
    } finally {
      inFlightRef.current = false;
      setSaving(false);
    }
  }

  async function handlePrint() {
    const entry = await save();
    if (!entry) return;
    setPrintNonce((value) => value + 1);
  }

  function restore(entry: CarnetSavedEntry) {
    setFields(entry.fields);
    setLastSaved(entry);
    lastKeyRef.current = carnetFieldsKey(entry.fields);
    setInfo(`Version du ${formatSavedAt(entry.createdAt)} reprise.`);
    setError("");
  }

  return (
    <>
      <CarnetPrintStyles />

      <div
        className="no-print fixed inset-0 z-50 overflow-y-auto p-3 sm:p-6"
        style={{ background: "rgba(11,31,42,0.62)" }}
        onClick={onClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Aperçu du carnet patient avant impression"
          className="relative mx-auto w-full max-w-[1060px] rounded-[20px] bg-white shadow-2xl"
          onClick={(event) => event.stopPropagation()}
        >
          {/* Barre de titre */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7EEF2] px-4 py-3.5 sm:px-6">
            <div className="min-w-0">
              <h2 className="text-[17px] font-extrabold text-ink">Carnet patient</h2>
              <p className="truncate text-xs text-muted">{patient.name} · aperçu avant impression</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="whitespace-nowrap rounded-full bg-[#DFF3EF] px-3 py-1 text-[10px] font-extrabold tracking-[0.8px] text-[#0B5F54]">
                A5 portrait · 148 × 210 mm
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer l'aperçu"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2EAEF] text-[#6B818D] transition-colors hover:bg-[#F2F5F7]"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 px-4 py-4 sm:px-6 sm:py-5 lg:grid-cols-[minmax(0,1fr)_350px]">
            {/* Aperçu */}
            <div className="min-w-0">
              <div className="rounded-[16px] border border-[#E2EAEF] bg-[#EEF3F6] p-3 sm:p-5">
                <div ref={stageRef} className="w-full overflow-hidden">
                  <div
                    className="mx-auto"
                    style={{
                      width: CARNET_WIDTH_MM * MM_TO_PX * scale,
                      height: CARNET_HEIGHT_MM * MM_TO_PX * scale,
                    }}
                  >
                    <div
                      style={{
                        width: `${CARNET_WIDTH_MM}mm`,
                        height: `${CARNET_HEIGHT_MM}mm`,
                        transform: `scale(${scale})`,
                        transformOrigin: "top left",
                      }}
                    >
                      <CarnetPaper
                        logoUrl={logoUrl}
                        structure={structure}
                        fields={fields}
                        appointments={upcoming}
                        savedAt={lastSaved?.createdAt ?? null}
                      />
                    </div>
                  </div>
                </div>
              </div>
              <p className="mt-2 px-1 text-[11.5px] leading-relaxed text-[#7B909C]">
                Le carnet tient exactement sur une feuille A5 portrait. Chaque impression enregistre une
                version dans le dossier, même si le patient perd son papier.
                {upcoming.length === 0
                  ? " Aucun rendez-vous à venir : les lignes du registre resteront libres."
                  : upcoming.length > CARNET_MAX_APPOINTMENTS
                    ? ` ${upcoming.length} rendez-vous à venir ; les ${CARNET_MAX_APPOINTMENTS} prochains figurent sur le carnet.`
                    : ` ${upcoming.length} prochain${upcoming.length > 1 ? "s" : ""} rendez-vous repris de l'agenda.`}
              </p>
            </div>

            {/* Réglages + formulaire + historique */}
            <div className="flex min-w-0 flex-col gap-4">
              <div className="rounded-[14px] border border-[#E2EAEF] bg-[#F7FAFB] p-3.5">
                <p className="text-[10.5px] font-extrabold uppercase tracking-[1.2px] text-[#8CA1AC]">
                  Réglages d&apos;impression
                </p>
                <ul className="mt-2 space-y-1 text-[12.5px] leading-relaxed text-[#4B5F6B]">
                  <li className="flex gap-2"><span className="text-[#0B7A6B]">•</span><span>Papier <b className="text-ink">A5</b>, orientation <b className="text-ink">portrait</b></span></li>
                  <li className="flex gap-2"><span className="text-[#0B7A6B]">•</span><span>Échelle <b className="text-ink">100 %</b> (taille réelle)</span></li>
                  <li className="flex gap-2"><span className="text-[#0B7A6B]">•</span><span>Marges <b className="text-ink">aucune</b></span></li>
                </ul>
                <p className="mt-2 text-[11px] leading-relaxed text-[#8CA1AC]">
                  C&apos;est un vrai A5 portrait : rien n&apos;est agrandi ni recadré.
                </p>
              </div>

              <div className="rounded-[14px] border border-[#E2EAEF] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10.5px] font-extrabold uppercase tracking-[1.2px] text-[#8CA1AC]">
                    Informations du carnet
                  </p>
                  <button
                    type="button"
                    onClick={() => setEditOpen((value) => !value)}
                    className="text-[11.5px] font-bold text-[#0B7A6B]"
                    aria-expanded={editOpen}
                  >
                    {editOpen ? "Terminer" : "Modifier"}
                  </button>
                </div>

                {editOpen ? (
                  <div className="mt-2.5 grid gap-2.5">
                    <div>
                      <label className="lbl" htmlFor="carnet-prenoms">Prénoms</label>
                      <input id="carnet-prenoms" className="in" value={fields.prenoms} maxLength={120}
                        onChange={(e) => update({ prenoms: e.target.value })} />
                    </div>
                    <div>
                      <label className="lbl" htmlFor="carnet-nom">Nom</label>
                      <input id="carnet-nom" className="in" value={fields.nom} maxLength={120}
                        onChange={(e) => update({ nom: e.target.value })} />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="lbl" htmlFor="carnet-naissance">Année naiss.</label>
                        <input id="carnet-naissance" className="in" value={fields.birthYear} maxLength={4} inputMode="numeric"
                          onChange={(e) => update({ birthYear: e.target.value })} placeholder="1992" />
                      </div>
                      <div>
                        <label className="lbl" htmlFor="carnet-relation">Lien</label>
                        <SelectField id="carnet-relation" value={fields.relation}
                          onChange={(value) => update({ relation: value as CarnetFields["relation"] })}
                          options={[
                            { value: "", label: "—" },
                            { value: "pere", label: "Père" },
                            { value: "mere", label: "Mère" },
                            { value: "autre", label: "Autre" },
                          ]}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="lbl" htmlFor="carnet-responsable">Personne responsable</label>
                      <input id="carnet-responsable" className="in" value={fields.guardian} maxLength={120}
                        onChange={(e) => update({ guardian: e.target.value })} />
                    </div>
                    <div>
                      <label className="lbl" htmlFor="carnet-adresse">Adresse</label>
                      <input id="carnet-adresse" className="in" value={fields.address} maxLength={160}
                        onChange={(e) => update({ address: e.target.value })} />
                    </div>
                    <div>
                      <label className="lbl" htmlFor="carnet-premiere">Date de la 1ère consultation</label>
                      <DatePicker id="carnet-premiere" value={fields.firstVisit}
                        onChange={(value) => update({ firstVisit: value })} ariaLabel="Date de la première consultation" />
                    </div>
                  </div>
                ) : (
                  <dl className="mt-2.5 grid gap-1.5 text-[12.5px] leading-relaxed">
                    <div className="flex gap-2">
                      <dt className="w-[104px] shrink-0 text-[#8CA1AC]">Identité</dt>
                      <dd className="min-w-0 flex-1 truncate font-bold text-ink">
                        {[fields.prenoms, fields.nom].filter(Boolean).join(" ") || "—"}
                      </dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="w-[104px] shrink-0 text-[#8CA1AC]">Naissance</dt>
                      <dd className="min-w-0 flex-1 text-ink">{fields.birthYear || "—"}</dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="w-[104px] shrink-0 text-[#8CA1AC]">Responsable</dt>
                      <dd className="min-w-0 flex-1 truncate text-ink">
                        {fields.guardian
                          ? `${fields.guardian}${fields.relation ? ` (${RELATION_LABEL[fields.relation]})` : ""}`
                          : "—"}
                      </dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="w-[104px] shrink-0 text-[#8CA1AC]">Adresse</dt>
                      <dd className="min-w-0 flex-1 truncate text-ink">{fields.address || "—"}</dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="w-[104px] shrink-0 text-[#8CA1AC]">1ère consultation</dt>
                      <dd className="min-w-0 flex-1 text-ink">
                        {fields.firstVisit ? formatCarnetDate(fields.firstVisit) : "—"}
                      </dd>
                    </div>
                  </dl>
                )}
              </div>

              <div className="rounded-[14px] border border-[#E2EAEF] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10.5px] font-extrabold uppercase tracking-[1.2px] text-[#8CA1AC]">
                    Historique du dossier
                  </p>
                  <span className="rounded-full bg-[#F2F5F7] px-2 py-0.5 text-[10.5px] font-extrabold text-muted">
                    {history.length}
                  </span>
                </div>
                {lastSaved ? (
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#0B5F54]">
                    Dernière version : {formatSavedAt(lastSaved.createdAt)}
                  </p>
                ) : (
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#8CA1AC]">
                    Aucune version enregistrée. La première impression créera l&apos;historique.
                  </p>
                )}
                {identityVariants > 1 ? (
                  <p className="mt-1.5 rounded-[10px] bg-[#FFF7E6] px-2.5 py-1.5 text-[11px] font-semibold leading-relaxed text-[#8A5A00]">
                    Plusieurs identités différentes sont enregistrées sous ce même nom. Vérifiez
                    l&apos;année de naissance et le responsable avant de reprendre une version.
                  </p>
                ) : null}
                {history.length > 0 ? (
                  <ul className="mt-2 max-h-[168px] space-y-1.5 overflow-y-auto pr-1">
                    {history.slice(0, 8).map((entry) => (
                      <li key={entry.id} className="flex items-center justify-between gap-2 rounded-[10px] bg-[#F7FAFB] px-2.5 py-1.5">
                        <span className="min-w-0">
                          <span className="block text-[11.5px] font-bold text-ink">{formatSavedAt(entry.createdAt)}</span>
                          <span className="block truncate text-[10.5px] text-muted">
                            {[entry.fields.prenoms, entry.fields.nom].filter(Boolean).join(" ") || patient.name}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => restore(entry)}
                          className="shrink-0 text-[11px] font-bold text-[#0B7A6B]"
                        >
                          Reprendre
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>

              {error ? <p className="text-[12px] font-semibold text-danger">{error}</p> : null}
              {info ? <p className="text-[12px] font-semibold text-[#0B5F54]">{info}</p> : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7EEF2] px-4 py-3.5 sm:px-6">
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving}
              className="btn-secondary"
              style={{ height: 44, borderRadius: 14, fontSize: 13, opacity: saving ? 0.6 : 1 }}
            >
              {saving ? "Enregistrement…" : "Enregistrer au dossier"}
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="btn-secondary"
                style={{ height: 44, borderRadius: 14, fontSize: 13 }}
              >
                Fermer
              </button>
              <button
                type="button"
                onClick={() => void handlePrint()}
                disabled={saving}
                className="go"
                style={{ height: 44, padding: "0 22px", borderRadius: 14, fontSize: 13, width: "auto", opacity: saving ? 0.6 : 1 }}
              >
                Enregistrer et imprimer
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Seul ce carnet part à l'impression : l'aperçu est masqué. */}
      <div className="hidden print:block">
        <CarnetPaper
          logoUrl={logoUrl}
          structure={structure}
          fields={fields}
          appointments={upcoming}
          savedAt={lastSaved?.createdAt ?? null}
        />
      </div>
    </>
  );
}
