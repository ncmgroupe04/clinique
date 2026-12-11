import type { CSSProperties, ReactNode } from "react";
import {
  CARNET_APPOINTMENT_ROWS,
  CARNET_HEIGHT_MM,
  CARNET_MAX_APPOINTMENTS,
  CARNET_PAGE_SIZE,
  CARNET_WIDTH_MM,
  formatCarnetDate,
  formatCarnetTime,
  type CarnetAppointment,
  type CarnetFields,
} from "@/lib/carnet";

export type { CarnetFields };

export type CarnetStructure = {
  name: string;
  address: string | null;
  phone: string | null;
  header_text: string | null;
};

const INK = "#132A33";
const MUTED = "#6B808B";
const RULE = "#C6D4DA";
const HAIRLINE = "#E4EBEF";
const ACCENT = "#0B6B5E";

const RELATIONS = [
  { key: "pere", label: "Père" },
  { key: "mere", label: "Mère" },
  { key: "autre", label: "Autre" },
] as const;

const SMALL_CAPS: CSSProperties = {
  flexShrink: 0,
  fontSize: "4.1pt",
  fontWeight: 700,
  letterSpacing: "0.24mm",
  lineHeight: 1.1,
  textTransform: "uppercase",
  color: MUTED,
  whiteSpace: "nowrap",
};

function Field({
  label,
  value,
  full,
  wrap,
  children,
}: {
  label: string;
  value?: string;
  full?: boolean;
  wrap?: boolean;
  children?: ReactNode;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "baseline",
        gap: "1.8mm",
        minWidth: 0,
        gridColumn: full ? "1 / -1" : undefined,
        borderBottom: `0.18mm solid ${HAIRLINE}`,
        padding: "1.35mm 0 1.05mm",
      }}
    >
      <span style={SMALL_CAPS}>{label}</span>
      {children ?? (
        <span
          style={{
            flex: 1,
            minWidth: 0,
            fontSize: "7.2pt",
            fontWeight: 700,
            lineHeight: 1.15,
            color: INK,
            borderBottom: value ? "none" : "0.2mm dotted #B9C8D0",
            ...(wrap
              ? {
                  overflowWrap: "anywhere",
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                }
              : { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }),
          }}
        >
          {value || "\u00A0"}
        </span>
      )}
    </div>
  );
}

function Relations({ value }: { value: CarnetFields["relation"] }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: "4.2mm", minWidth: 0 }}>
      {RELATIONS.map((relation) => {
        const checked = value === relation.key;
        return (
          <span
            key={relation.key}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "1.1mm",
              fontSize: "6pt",
              fontWeight: 600,
              lineHeight: 1,
              color: INK,
            }}
          >
            {relation.label}
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: "2.6mm",
                height: "2.6mm",
                borderRadius: "50%",
                border: `0.24mm solid ${checked ? ACCENT : "#A9BAC3"}`,
                background: checked ? ACCENT : "transparent",
              }}
            >
              {checked ? (
                <span style={{ width: "1mm", height: "1mm", borderRadius: "50%", background: "#fff" }} />
              ) : null}
            </span>
          </span>
        );
      })}
    </span>
  );
}

/**
 * Carnet patient — document imprimable A5 portrait (148 × 210 mm).
 * En-tête complet de la structure, identité en champs à compléter, puis un
 * registre à une colonne : neuf lignes de rendez-vous, remplies dans l'ordre
 * de l'agenda et laissées libres pour l'écriture à la main.
 */
export default function CarnetPaper({
  logoUrl,
  structure,
  fields,
  appointments,
  savedAt,
}: {
  logoUrl: string | null;
  structure: CarnetStructure | null;
  fields: CarnetFields;
  appointments: CarnetAppointment[];
  savedAt?: string | null;
}) {
  const clinicName = (structure?.name ?? "Clinique")
    .replace(/\bGroupe\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const addressLine = [structure?.address, structure?.phone ? `Tél. ${structure.phone}` : null]
    .filter(Boolean)
    .join(" · ");
  const shown = appointments.slice(0, CARNET_MAX_APPOINTMENTS);
  const hidden = appointments.length - shown.length;

  return (
    <section
      className="carnet-paper bg-white"
      style={{
        width: `${CARNET_WIDTH_MM}mm`,
        height: `${CARNET_HEIGHT_MM}mm`,
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        padding: "5mm 5.4mm",
        color: INK,
        fontFamily: "Arial, Helvetica, sans-serif",
        border: "0.25mm solid #D5E0E6",
        boxShadow: "0 14px 36px rgba(11,31,42,.14)",
      }}
    >
      {/* ---------------- En-tête de la structure ---------------- */}
      <header
        style={{
          position: "relative",
          textAlign: "center",
          paddingLeft: logoUrl ? "12mm" : 0,
          paddingRight: logoUrl ? "12mm" : 0,
          paddingBottom: "2mm",
          borderBottom: `0.55mm solid ${INK}`,
        }}
      >
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logoUrl}
            alt="Logo"
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              maxHeight: "9mm",
              maxWidth: "10.5mm",
              objectFit: "contain",
            }}
          />
        ) : null}

        {structure?.header_text ? (
          <div
            style={{
              fontSize: "4.1pt",
              fontWeight: 700,
              letterSpacing: "0.26mm",
              lineHeight: 1.3,
              textTransform: "uppercase",
              color: MUTED,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {structure.header_text}
          </div>
        ) : null}

        <div
          style={{
            marginTop: structure?.header_text ? "0.4mm" : 0,
            fontSize: "8.2pt",
            fontWeight: 800,
            letterSpacing: "0.1mm",
            lineHeight: 1.2,
            textTransform: "uppercase",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {clinicName}
        </div>

        {addressLine ? (
          <div
            style={{
              marginTop: "0.75mm",
              fontSize: "4.7pt",
              lineHeight: 1.25,
              color: MUTED,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {addressLine}
          </div>
        ) : null}
      </header>

      {/* ---------------- Titre du carnet ---------------- */}
      <div
        style={{
          position: "relative",
          height: "8.4mm",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          marginTop: "2.8mm",
        }}
      >
        <div style={{ position: "absolute", left: 0, right: 0, top: "50%", height: "0.25mm", background: INK }} />
        <div
          style={{
            position: "relative",
            background: "#fff",
            padding: "0 3.6mm",
            lineHeight: 1,
          }}
        >
          <span
            style={{
              display: "inline-block",
              border: `0.32mm solid ${INK}`,
              padding: "1mm 4.4mm",
              fontSize: "8.2pt",
              fontWeight: 800,
              letterSpacing: "1.05mm",
              textIndent: "1.05mm",
              lineHeight: 1.05,
              whiteSpace: "nowrap",
            }}
          >
            CARNET PATIENT
          </span>
        </div>
      </div>

      {/* ---------------- Identité ---------------- */}
      <section style={{ marginTop: "2.2mm" }}>
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            justifyContent: "space-between",
            gap: "2mm",
            paddingBottom: "0.85mm",
            borderBottom: `0.35mm solid ${INK}`,
          }}
        >
          <span style={{ fontSize: "6.4pt", fontWeight: 800, letterSpacing: "0.55mm", lineHeight: 1.05 }}>
            IDENTITÉ
          </span>
          <span style={{ fontSize: "3.9pt", letterSpacing: "0.18mm", color: MUTED, textTransform: "uppercase" }}>
            Dossier patient
          </span>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: "4.4mm" }}>
          <Field label="Prénoms" value={fields.prenoms} />
          <Field label="Nom" value={fields.nom} />
          <Field label="Année naiss." value={fields.birthYear} />
          <Field label="Responsable" value={fields.guardian} />
          <Field label="Lien de parenté" full>
            <Relations value={fields.relation} />
          </Field>
          <Field label="Adresse" value={fields.address} full wrap />
          <Field
            label="1ère consultation"
            value={fields.firstVisit ? formatCarnetDate(fields.firstVisit) : ""}
            full
          />
        </div>
      </section>

      {/* ---------------- Rendez-vous ---------------- */}
      <section
        style={{
          flex: 1,
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
          marginTop: "2.4mm",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            justifyContent: "space-between",
            gap: "2mm",
            paddingBottom: "0.9mm",
            borderBottom: `0.45mm solid ${INK}`,
          }}
        >
          <span style={{ fontSize: "6.9pt", fontWeight: 800, letterSpacing: "0.6mm", lineHeight: 1.05 }}>
            RENDEZ-VOUS
          </span>
          <span style={{ fontSize: "4pt", fontWeight: 700, letterSpacing: "0.18mm", color: MUTED }}>
            {appointments.length > 0 ? `${appointments.length} À VENIR` : "AUCUN RENDEZ-VOUS"}
          </span>
        </div>

        <div
          style={{
            display: "flex",
            gap: "2mm",
            padding: "0.85mm 0 0.7mm",
            borderBottom: `0.2mm solid ${RULE}`,
            fontSize: "3.8pt",
            fontWeight: 700,
            letterSpacing: "0.22mm",
            textTransform: "uppercase",
            color: MUTED,
          }}
        >
          <span style={{ width: "15mm", flexShrink: 0 }}>Date</span>
          <span style={{ width: "8.5mm", flexShrink: 0 }}>Heure</span>
          <span>Motif</span>
        </div>

        <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
          <tbody>
            {Array.from({ length: CARNET_APPOINTMENT_ROWS }, (_, index) => {
              const appointment = shown[index];
              return (
                <tr key={appointment?.id ?? `ligne-${index}`}>
                  <td
                    style={{
                      height: "6.8mm",
                      padding: 0,
                      verticalAlign: "middle",
                      borderBottom: `0.18mm solid ${HAIRLINE}`,
                    }}
                  >
                    {appointment ? (
                      <div style={{ display: "flex", gap: "2mm", alignItems: "baseline", minWidth: 0 }}>
                        <span
                          style={{
                            width: "15mm",
                            flexShrink: 0,
                            fontSize: "6.3pt",
                            fontWeight: 800,
                            lineHeight: 1.1,
                            whiteSpace: "nowrap",
                          }}
                        >
                          {formatCarnetDate(appointment.appointment_date)}
                        </span>
                        <span
                          style={{
                            width: "8.5mm",
                            flexShrink: 0,
                            fontSize: "6.1pt",
                            fontWeight: 700,
                            lineHeight: 1.1,
                            color: ACCENT,
                          }}
                        >
                          {formatCarnetTime(appointment.appointment_time)}
                        </span>
                        <span
                          style={{
                            flex: 1,
                            minWidth: 0,
                            fontSize: "6pt",
                            lineHeight: 1.15,
                            color: "#3B505C",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {appointment.motif || "Consultation"}
                        </span>
                      </div>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {hidden > 0 ? (
          <div style={{ marginTop: "1mm", fontSize: "4.5pt", fontStyle: "italic", color: MUTED }}>
            + {hidden} autre{hidden > 1 ? "s" : ""} rendez-vous dans l&apos;agenda
          </div>
        ) : null}
      </section>

      {/* ---------------- Pied de page ---------------- */}
      <footer
        style={{
          marginTop: "2mm",
          paddingTop: "1.2mm",
          borderTop: `0.22mm solid ${RULE}`,
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: "3mm",
          fontSize: "4.1pt",
          letterSpacing: "0.12mm",
          lineHeight: 1.3,
          color: MUTED,
        }}
      >
        <span>Carnet personnel — à présenter à chaque consultation.</span>
        {savedAt ? <span style={{ flexShrink: 0 }}>Version du {formatCarnetDate(savedAt.slice(0, 10))}</span> : null}
      </footer>
    </section>
  );
}

export function CarnetPrintStyles() {
  return (
    <style>{`@media print {
      @page { size: ${CARNET_PAGE_SIZE}; margin: 0; }
      body *:not(.carnet-paper):not(.carnet-paper *):not(:has(.carnet-paper)) { display: none !important; }
      .carnet-paper { position: absolute !important; left: 0; top: 0; margin: 0 !important; box-shadow: none !important; border: none !important; border-radius: 0 !important; }
      .no-print { display: none !important; }
    }`}</style>
  );
}
