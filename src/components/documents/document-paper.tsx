import type {
  DocumentBlock,
  DocumentDefinition,
  DocumentField,
  DocumentLayout,
  DocumentStructure,
  DocumentValue,
  DocumentValues,
} from "@/lib/documents/types";

const CHECKED = "☑";
const UNCHECKED = "☐";

function asText(value: DocumentValue | undefined): string {
  return typeof value === "string" ? value : "";
}

function asList(value: DocumentValue | undefined): string[] {
  return Array.isArray(value) ? value : [];
}

function isChecked(value: DocumentValue | undefined): boolean {
  const text = asText(value).trim().toLowerCase();
  return text === "oui" || text === "1" || text === "true";
}

function Dotted({ spacingMm, grow = true }: { spacingMm: number; grow?: boolean }) {
  return (
    <span
      aria-hidden
      style={{
        display: "inline-block",
        flex: grow ? 1 : undefined,
        width: grow ? undefined : "100%",
        minWidth: "12mm",
        height: `${Math.max(spacingMm, 5)}mm`,
        borderBottom: "1px dotted #94a3b8",
      }}
    />
  );
}

function ValueOrDotted({ value, spacingMm }: { value: string; spacingMm: number }) {
  if (!value.trim()) return <Dotted spacingMm={spacingMm} />;
  return (
    <span
      style={{
        flex: 1,
        minWidth: 0,
        borderBottom: "1px solid #cbd5e1",
        whiteSpace: "pre-wrap",
        overflowWrap: "anywhere",
        fontWeight: 600,
      }}
    >
      {value}
    </span>
  );
}

function FieldView({
  field,
  values,
  spacingMm,
  baseSize,
}: {
  field: DocumentField;
  values: DocumentValues;
  spacingMm: number;
  baseSize: number;
}) {
  const value = values[field.key];
  const type = field.type ?? "text";

  if (type === "checkboxes") {
    const selected = asList(value);
    return (
      <div style={{ width: "100%" }}>
        <span style={{ fontWeight: 700 }}>{field.label} : </span>
        <span style={{ display: "inline-flex", flexWrap: "wrap", gap: "1mm 4mm", marginTop: "1mm" }}>
          {(field.options ?? []).map((option) => (
            <span key={option} style={{ whiteSpace: "nowrap" }}>
              {selected.includes(option) ? CHECKED : UNCHECKED} {option}
            </span>
          ))}
        </span>
      </div>
    );
  }

  if (type === "checkbox") {
    return (
      <div style={{ width: "100%" }}>
        {isChecked(value) ? CHECKED : UNCHECKED} {field.label}
      </div>
    );
  }

  if (type === "textarea") {
    const text = asText(value);
    const lines = Math.max(field.lines ?? 3, text ? text.split("\n").length : 0);
    if (text) {
      return (
        <div style={{ width: "100%" }}>
          <div style={{ fontWeight: 700, marginBottom: "0.6mm" }}>{field.label} :</div>
          <div
            style={{
              whiteSpace: "pre-wrap",
              overflowWrap: "anywhere",
              minHeight: `${spacingMm}mm`,
              borderBottom: "1px solid #cbd5e1",
              paddingBottom: "0.5mm",
            }}
          >
            {text}
          </div>
        </div>
      );
    }
    return (
      <div style={{ width: "100%" }}>
        <div style={{ fontWeight: 700, marginBottom: "0.6mm" }}>{field.label} :</div>
        {Array.from({ length: lines }, (_, i) => (
          <div key={i} style={{ height: `${spacingMm}mm`, borderBottom: "1px dotted #94a3b8" }} />
        ))}
      </div>
    );
  }

  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: "1.2mm", minWidth: 0, fontSize: baseSize }}>
      <span style={{ fontWeight: 700, whiteSpace: "nowrap" }}>{field.label} :</span>
      <ValueOrDotted value={asText(value)} spacingMm={spacingMm} />
    </div>
  );
}

function TableView({
  block,
  spacingMm,
  baseSize,
}: {
  block: Extract<DocumentBlock, { kind: "table" }>;
  spacingMm: number;
  baseSize: number;
}) {
  return (
    <div style={{ width: "100%", marginTop: "1.5mm" }}>
      {block.title ? <div style={{ fontWeight: 700, marginBottom: "1mm" }}>{block.title}</div> : null}
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: baseSize * 0.9, tableLayout: "fixed" }}>
        <thead>
          <tr>
            {block.columns.map((column) => (
              <th
                key={column.key}
                style={{
                  width: column.width,
                  border: "1px solid #94a3b8",
                  background: "#f1f5f9",
                  padding: "0.8mm",
                  textAlign: "left",
                  fontWeight: 700,
                }}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: block.rows }, (_, row) => (
            <tr key={row}>
              {block.columns.map((column) => (
                <td key={column.key} style={{ border: "1px solid #94a3b8", height: `${spacingMm}mm` }} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function VitalsView({
  block,
  spacingMm,
  baseSize,
}: {
  block: Extract<DocumentBlock, { kind: "vitals" }>;
  spacingMm: number;
  baseSize: number;
}) {
  const days = block.days ?? 7;
  const parameters = block.parameters ?? [];
  return (
    <div style={{ width: "100%", marginTop: "1.5mm" }}>
      {block.title ? <div style={{ fontWeight: 700, marginBottom: "1mm" }}>{block.title}</div> : null}
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: baseSize * 0.78, tableLayout: "fixed" }}>
        <thead>
          <tr>
            <th style={{ border: "1px solid #94a3b8", background: "#f1f5f9", width: "16%", padding: "0.6mm" }}>
              Paramètre
            </th>
            {Array.from({ length: days }, (_, day) => (
              <th key={day} colSpan={2} style={{ border: "1px solid #94a3b8", background: "#f1f5f9", padding: "0.4mm" }}>
                J{day + 1}
              </th>
            ))}
          </tr>
          <tr>
            <th style={{ border: "1px solid #94a3b8", background: "#f8fafc" }} />
            {Array.from({ length: days }, (_, day) => (
              <FragmentHeaderRow key={day} />
            ))}
          </tr>
        </thead>
        <tbody>
          {parameters.map((parameter) => (
            <tr key={parameter}>
              <td style={{ border: "1px solid #94a3b8", padding: "0.5mm", fontWeight: 600 }}>{parameter}</td>
              {Array.from({ length: days * 2 }, (_, i) => (
                <td key={i} style={{ border: "1px solid #94a3b8", height: `${spacingMm}mm` }} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FragmentHeaderRow() {
  return (
    <>
      <th style={{ border: "1px solid #94a3b8", background: "#f8fafc", fontWeight: 500 }}>M</th>
      <th style={{ border: "1px solid #94a3b8", background: "#f8fafc", fontWeight: 500 }}>S</th>
    </>
  );
}

function PatientBox({ values, spacingMm }: { values: DocumentValues; spacingMm: number }) {
  const rows = [
    { key: "patient_nom", label: "Nom" },
    { key: "patient_prenoms", label: "Prénoms" },
    { key: "patient_age", label: "Âge" },
    { key: "patient_sexe", label: "Sexe" },
    { key: "patient_dossier", label: "Dossier" },
    { key: "prise_en_charge", label: "Prise en charge" },
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.7mm", minWidth: "42mm" }}>
      {rows.map((row) => (
        <div key={row.key} style={{ display: "flex", alignItems: "flex-end", gap: "1mm" }}>
          <span style={{ color: "#8ca1ac", whiteSpace: "nowrap" }}>{row.label} : </span>
          <ValueOrDotted value={asText(values[row.key])} spacingMm={spacingMm * 0.55} />
        </div>
      ))}
    </div>
  );
}

function BlockView({
  block,
  values,
  spacingMm,
  baseSize,
}: {
  block: DocumentBlock;
  values: DocumentValues;
  spacingMm: number;
  baseSize: number;
}) {
  switch (block.kind) {
    case "section":
      return (
        <div style={{ marginTop: "2.5mm", width: "100%" }}>
          <div
            style={{
              fontWeight: 800,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              borderBottom: "1px solid #cbd5e1",
              paddingBottom: "0.6mm",
              marginBottom: "1.2mm",
            }}
          >
            {block.title}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "1.6mm 5mm" }}>
            {block.fields.map((field) => (
              <div
                key={field.key}
                style={{ flex: (field.type ?? "text") === "text" ? "1 1 45%" : "1 1 100%", minWidth: 0 }}
              >
                <FieldView field={field} values={values} spacingMm={spacingMm} baseSize={baseSize} />
              </div>
            ))}
          </div>
        </div>
      );
    case "table":
      return <TableView block={block} spacingMm={spacingMm} baseSize={baseSize} />;
    case "vitals":
      return <VitalsView block={block} spacingMm={spacingMm} baseSize={baseSize} />;
    case "legal":
      return (
        <p style={{ marginTop: "2mm", fontSize: baseSize * 0.85, fontStyle: "italic", color: "#475569", lineHeight: 1.45 }}>
          {block.text}
        </p>
      );
    case "signature":
      return (
        <div style={{ display: "flex", justifyContent: block.second ? "space-between" : "flex-end", gap: "10mm", marginTop: "4mm" }}>
          {block.second ? (
            <div style={{ width: "40%" }}>
              <div style={{ height: "12mm" }} />
              <div style={{ borderTop: "1px solid #64748b", paddingTop: "0.8mm", fontSize: baseSize * 0.85, fontWeight: 600 }}>
                {block.second}
              </div>
            </div>
          ) : null}
          <div style={{ width: "40%", textAlign: "right" }}>
            <div style={{ height: "12mm" }} />
            <div style={{ borderTop: "1px solid #64748b", paddingTop: "0.8mm", fontSize: baseSize * 0.85, fontWeight: 600 }}>
              {block.label ?? "Signature et cachet"}
            </div>
          </div>
        </div>
      );
  }
}

export default function DocumentPaper({
  definition,
  structure,
  layout,
  values,
  number,
  fullWidth = false,
  page = false,
}: {
  definition: DocumentDefinition;
  structure: DocumentStructure;
  layout: DocumentLayout;
  values: DocumentValues;
  number?: number | null;
  /** Aperçu pleine largeur (le document occupe toute la colonne disponible). */
  fullWidth?: boolean;
  /** Aperçu type Word : feuille centrée au format réel (A4/A5/paysage). */
  page?: boolean;
}) {
  const baseSize = (definition.format === "A5" ? 10 : 10.5) * layout.fontScale;
  const a5 = definition.format === "A5";
  const landscape = definition.format === "A4-paysage";
  const maxWidth = landscape ? 980 : a5 ? 560 : 760;

  const renderPaper = (duplicate: boolean) => (
    <section
      key={duplicate ? "duplicate" : "original"}
      className="document-paper"
      style={{
        width: "100%",
        maxWidth: fullWidth ? "none" : maxWidth,
        margin: fullWidth ? 0 : "0 auto",
        aspectRatio: page ? (a5 ? "148 / 210" : landscape ? "297 / 210" : "210 / 297") : undefined,
        background: "#ffffff",
        border: "1px solid #e2eaef",
        borderRadius: 12,
        boxShadow: "0 10px 34px rgba(11,31,42,.10)",
        padding: `${layout.marginMm}mm`,
        fontSize: baseSize,
        color: "#0b1f2a",
        lineHeight: 1.35,
        printColorAdjust: "exact",
        WebkitPrintColorAdjust: "exact",
      }}
    >
      {duplicate ? (
        <div style={{ textAlign: "center", fontWeight: 800, letterSpacing: "0.2em", fontSize: baseSize * 0.9, marginBottom: "1mm" }}>
          DUPLICATA
        </div>
      ) : null}

      <div style={{ display: "flex", justifyContent: "space-between", gap: "4mm", alignItems: "flex-start" }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          {layout.showLogo && structure.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={structure.logoUrl}
              alt="Logo"
              style={{ maxHeight: a5 ? 30 : 36, maxWidth: a5 ? 100 : 120, objectFit: "contain", marginBottom: 3 }}
            />
          ) : null}
          <div style={{ fontWeight: 800, fontSize: baseSize * 1.15, lineHeight: 1.2 }}>{structure.name}</div>
          <div style={{ color: "#6b818d", fontSize: baseSize * 0.8, marginTop: "0.8mm" }}>
            {structure.address ? <>{structure.address}<br /></> : null}
            {structure.phone ? <>Tél. {structure.phone}<br /></> : null}
            {structure.headerText}
          </div>
        </div>
        <div style={{ textAlign: "right", fontSize: baseSize * 0.85, color: "#4b5f6b", flexShrink: 0 }}>
          <div style={{ fontWeight: 600 }}>
            {asText(values.ville) ? `À ${asText(values.ville)}, le ` : ""}
            {asText(values.date_document)}
          </div>
          <div style={{ fontWeight: 800, color: "#0b1f2a" }}>N° {number ?? "………"}</div>
          {layout.showPatientBox ? (
            <div style={{ marginTop: "2mm", textAlign: "left" }}>
              <PatientBox values={values} spacingMm={layout.lineSpacingMm} />
            </div>
          ) : null}
        </div>
      </div>

      <div
        style={{
          marginTop: "3mm",
          padding: "1.6mm 0",
          borderTop: "1px solid #e2eaef",
          borderBottom: "1px solid #e2eaef",
          textAlign: "center",
        }}
      >
        <div style={{ fontWeight: 800, letterSpacing: "0.22em", fontSize: baseSize * 1.25 }}>
          {(definition.paperTitle ?? definition.shortTitle).toUpperCase()}
        </div>
        {definition.paperSubtitle ? (
          <div style={{ color: "#8ca1ac", fontWeight: 600, letterSpacing: "0.12em", fontSize: baseSize * 0.75 }}>
            {definition.paperSubtitle}
          </div>
        ) : null}
      </div>

      {asText(values.medecin_nom) || asText(values.medecin_specialite) || asText(values.medecin_numero_ordre) ? (
        <div style={{ textAlign: "right", marginTop: "1.2mm", fontSize: baseSize * 0.9, fontWeight: 600 }}>
          {[
            asText(values.medecin_nom) ? `Dr ${asText(values.medecin_nom)}` : "",
            asText(values.medecin_specialite),
            asText(values.medecin_numero_ordre) ? `N° ordre ${asText(values.medecin_numero_ordre)}` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </div>
      ) : null}

      {definition.blocks.map((block, index) =>
        layout.hiddenBlocks.includes(index) && "optional" in block && block.optional ? null : (
          <BlockView
            key={`${block.kind}-${index}`}
            block={block}
            values={values}
            spacingMm={layout.lineSpacingMm}
            baseSize={baseSize}
          />
        ),
      )}
    </section>
  );

  return (
    <>
      {renderPaper(false)}
      {layout.duplicate && definition.duplicate ? renderPaper(true) : null}
    </>
  );
}

export function DocumentPrintStyles({
  definition,
  layout,
}: {
  definition: DocumentDefinition;
  layout: DocumentLayout;
}) {
  const pageSize =
    definition.format === "A5" ? "A5 portrait" : definition.format === "A4-paysage" ? "A4 landscape" : "A4 portrait";
  return (
    <style>{`@media print {
      @page { size: ${pageSize}; margin: ${layout.marginMm}mm; }
      body *:not(.document-print-area):not(.document-print-area *):not(:has(.document-print-area)) { display: none !important; }
      .document-print-area { display: block !important; }
      .document-paper {
        width: 100% !important;
        max-width: none !important;
        margin: 0 !important;
        padding: 0 !important;
        border: none !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        aspect-ratio: auto !important;
      }
      .document-paper + .document-paper { page-break-before: always; }
      .doc-preview-overlay { position: static !important; display: block !important; inset: auto !important; background: #fff !important; padding: 0 !important; }
      .doc-preview-chrome { display: none !important; }
      .doc-preview-scroll { overflow: visible !important; background: #fff !important; padding: 0 !important; border-radius: 0 !important; }
      .no-print { display: none !important; }
    }`}</style>
  );
}
