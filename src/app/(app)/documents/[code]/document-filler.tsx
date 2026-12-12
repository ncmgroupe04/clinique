"use client";

import Link from "next/link";
import { useState } from "react";
import DocumentPaper, { DocumentPrintStyles } from "@/components/documents/document-paper";
import SelectField from "@/components/select-field";
import { recordDocumentGeneration } from "@/app/actions/documents";
import { contextPrefillValues, patientPrefillValues, type PrefillPatient } from "@/lib/documents/prefill";
import type {
  DocumentDefinition,
  DocumentField,
  DocumentLayout,
  DocumentStructure,
  DocumentValue,
  DocumentValues,
} from "@/lib/documents/types";

type Mode = "vierge" | "rempli";

const ACTIVE_CHIP = { background: "#0b7a6b", borderColor: "#0b7a6b", color: "#fff" } as const;

/** Hauteur commune des contrôles du panneau (chips de mode, bouton imprimer). */
const CONTROL_HEIGHT = 52;

function FieldInput({
  field,
  value,
  onChange,
  hideLabel = false,
}: {
  field: DocumentField;
  value: DocumentValue | undefined;
  onChange: (value: DocumentValue) => void;
  hideLabel?: boolean;
}) {
  const type = field.type ?? "text";

  if (type === "textarea") {
    const rows = field.lines ?? 3;
    return (
      <label className="flex flex-col gap-1">
        {hideLabel ? null : <span className="lbl">{field.label}</span>}
        <textarea
          className="in"
          rows={rows}
          style={{
            height: "auto",
            minHeight: Math.max(120, rows * 32),
            padding: "12px 16px",
            lineHeight: 1.5,
            resize: "vertical",
          }}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
    );
  }

  if (type === "checkboxes") {
    const selected = Array.isArray(value) ? value : [];
    return (
      <fieldset className="flex flex-col gap-1">
        <legend className="lbl mb-1">{field.label}</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          {(field.options ?? []).map((option) => (
            <label key={option} className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
              <input
                type="checkbox"
                checked={selected.includes(option)}
                onChange={(event) =>
                  onChange(event.target.checked ? [...selected, option] : selected.filter((item) => item !== option))
                }
              />
              {option}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }

  if (type === "checkbox") {
    return (
      <label className="flex items-center gap-2 text-[13px] font-semibold text-ink">
        <input type="checkbox" checked={value === "oui"} onChange={(event) => onChange(event.target.checked ? "oui" : "")} />
        {field.label}
      </label>
    );
  }

  return (
    <label className="flex flex-col gap-1">
      <span className="lbl">{field.label}</span>
      <input
        className="in"
        value={typeof value === "string" ? value : ""}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

export default function DocumentFiller({
  definition,
  structure,
  layout,
  patients,
  doctorName,
  initialMode,
}: {
  definition: DocumentDefinition;
  structure: DocumentStructure;
  layout: DocumentLayout;
  patients: PrefillPatient[];
  doctorName: string;
  initialMode: Mode;
}) {
  const baseContext = (): DocumentValues =>
    contextPrefillValues({ structure, doctor: doctorName ? { name: doctorName } : null });

  /** Largeur de la feuille en aperçu : la barre d'outils s'aligne dessus. */
  const previewWidth =
    definition.format === "A4-paysage" ? 980 : definition.format === "A5" ? 560 : 760;

  const [mode, setMode] = useState<Mode>(initialMode);
  const [values, setValues] = useState<DocumentValues>(() => (initialMode === "rempli" ? baseContext() : {}));
  const [patientId, setPatientId] = useState("");
  const [number, setNumber] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const invalidateNumber = () => setNumber((current) => (current == null ? current : null));

  const setValue = (key: string, value: DocumentValue) => {
    invalidateNumber();
    setValues((prev) => ({ ...prev, [key]: value }));
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setMessage(null);
    if (next === "rempli" && Object.keys(values).length === 0) setValues(baseContext());
  };

  const onPatientChange = (id: string) => {
    invalidateNumber();
    setPatientId(id);
    const patient = patients.find((item) => item.id === id) ?? null;
    setValues((prev) => ({ ...prev, ...patientPrefillValues(patient) }));
  };

  const handlePrint = async () => {
    setMessage(null);
    if (mode === "rempli" && number == null) {
      setPrinting(true);
      const result = await recordDocumentGeneration({
        code: definition.code,
        patientId: patientId || null,
        payload: values,
      });
      setPrinting(false);
      if (!result.success) {
        setMessage(result.message ?? "Enregistrement impossible.");
        return;
      }
      setNumber(result.number ?? null);
    }
    requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
  };

  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
      <aside className="no-print card order-2 flex flex-col gap-4 p-4 xl:sticky xl:top-4 xl:max-h-[calc(100vh-2rem)] xl:overflow-y-auto [&>*]:shrink-0">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/documents"
            className="inline-flex w-fit items-center rounded-[8px] px-2.5 py-1.5 text-[12px] font-bold"
            style={{ background: "#e6f2f0", color: "#0b7a6b", border: "1px solid #0b7a6b" }}
          >
            ← Tous les documents
          </Link>
          <span className="chip">{definition.code}</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => switchMode("vierge")}
            className="chip"
            style={{ ...(mode === "vierge" ? ACTIVE_CHIP : {}), height: CONTROL_HEIGHT }}
          >
            Vierge (papier)
          </button>
          <button
            type="button"
            onClick={() => switchMode("rempli")}
            className="chip"
            style={{ ...(mode === "rempli" ? ACTIVE_CHIP : {}), height: CONTROL_HEIGHT }}
          >
            Rempli
          </button>
        </div>

        {mode === "rempli" ? (
          <>
            <label className="flex flex-col gap-1">
              <span className="lbl">Patient (dossier existant)</span>
              <SelectField
                ariaLabel="Patient (dossier existant)"
                value={patientId}
                onChange={(value) => onPatientChange(value)}
                options={[
                  { value: "", label: "— Aucun patient —" },
                  ...patients.map((patient) => ({
                    value: patient.id,
                    label: `${patient.full_name}${patient.phone ? ` · ${patient.phone}` : ""}`,
                  })),
                ]}
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="lbl">Sexe</span>
                <SelectField
                  ariaLabel="Sexe"
                  value={typeof values.patient_sexe === "string" ? values.patient_sexe : ""}
                  onChange={(value) => setValue("patient_sexe", value)}
                  options={[
                    { value: "", label: "—" },
                    { value: "M", label: "M" },
                    { value: "F", label: "F" },
                  ]}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="lbl">Prise en charge</span>
                <SelectField
                  ariaLabel="Prise en charge"
                  value={typeof values.prise_en_charge === "string" ? values.prise_en_charge : ""}
                  onChange={(value) => setValue("prise_en_charge", value)}
                  options={[
                    { value: "", label: "—" },
                    { value: "Comptant", label: "Comptant" },
                    { value: "IPM", label: "IPM" },
                    { value: "Assurance", label: "Assurance" },
                    { value: "Imputation", label: "Imputation" },
                  ]}
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="col-span-2 flex flex-col gap-1">
                <span className="lbl">Médecin prescripteur</span>
                <input
                  className="in"
                  value={typeof values.medecin_nom === "string" ? values.medecin_nom : ""}
                  onChange={(event) => setValue("medecin_nom", event.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="lbl">Spécialité</span>
                <input
                  className="in"
                  value={typeof values.medecin_specialite === "string" ? values.medecin_specialite : ""}
                  onChange={(event) => setValue("medecin_specialite", event.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="lbl">N° d&apos;ordre</span>
                <input
                  className="in"
                  value={typeof values.medecin_numero_ordre === "string" ? values.medecin_numero_ordre : ""}
                  onChange={(event) => setValue("medecin_numero_ordre", event.target.value)}
                />
              </label>
              <label className="col-span-2 flex flex-col gap-1">
                <span className="lbl">Ville</span>
                <input
                  className="in"
                  value={typeof values.ville === "string" ? values.ville : ""}
                  onChange={(event) => setValue("ville", event.target.value)}
                />
              </label>
            </div>

            {definition.blocks.map((block, index) =>
              block.kind === "section" ? (
                <div key={`${block.title}-${index}`} className="flex flex-col gap-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-wide text-muted">{block.title}</h3>
                  {block.fields.map((field) => (
                    <FieldInput
                      key={field.key}
                      field={field}
                      value={values[field.key]}
                      onChange={(value) => setValue(field.key, value)}
                      hideLabel={block.title.trim().toLowerCase() === field.label.trim().toLowerCase()}
                    />
                  ))}
                </div>
              ) : null,
            )}
          </>
        ) : (
          <p className="text-[12.5px] leading-snug text-muted">
            Le document s&apos;imprime vierge : les zones à remplir au stylo apparaissent en pointillés.
          </p>
        )}

        {message ? (
          <p className="rounded-[10px] bg-danger/10 px-3 py-2 text-[12.5px] font-semibold text-danger">{message}</p>
        ) : null}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="btn-secondary w-full"
            style={{ height: CONTROL_HEIGHT }}
          >
            👁 Aperçu
          </button>
          <button
            type="button"
            onClick={handlePrint}
            disabled={printing}
            className="go w-full shrink-0"
            style={{ height: CONTROL_HEIGHT }}
          >
            {printing ? "Enregistrement…" : "🖨 Imprimer"}
          </button>
        </div>
        {number != null ? <p className="text-center text-[11px] font-semibold text-muted">N° {number}</p> : null}
      </aside>

      {previewOpen ? null : (
        <div className="order-1 overflow-x-auto pb-4">
          <div className="document-print-area flex flex-col items-center gap-6">
            <DocumentPaper
              definition={definition}
              structure={structure}
              layout={layout}
              values={mode === "vierge" ? {} : values}
              number={mode === "rempli" ? number : null}
              fullWidth
            />
          </div>
        </div>
      )}
      <DocumentPrintStyles definition={definition} layout={layout} />

      {previewOpen ? (
        <div
          className="doc-preview-overlay fixed inset-0 z-50 overflow-auto bg-[#0b1f2a]/50 p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Aperçu avant impression"
        >
          <div className="mx-auto flex w-full flex-col gap-2" style={{ maxWidth: previewWidth }}>
            <div className="doc-preview-chrome sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 rounded-[10px] bg-white px-3 py-2 shadow-sm">
              <span className="text-[13px] font-bold text-ink">Aperçu · {definition.shortTitle}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewOpen(false)}
                  className="btn-secondary"
                  style={{ height: 40, padding: "0 16px", fontSize: 13 }}
                >
                  Fermer
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  disabled={printing}
                  className="go"
                  style={{ height: 40, width: "auto", padding: "0 18px", fontSize: 13 }}
                >
                  {printing ? "Enregistrement…" : "🖨 Imprimer"}
                </button>
              </div>
            </div>
            <div className="doc-preview-scroll">
              <div className="document-print-area">
                <DocumentPaper
                  definition={definition}
                  structure={structure}
                  layout={layout}
                  values={mode === "vierge" ? {} : values}
                  number={mode === "rempli" ? number : null}
                  page
                />
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
