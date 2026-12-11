/**
 * Le carnet tient sur une feuille A5 en portrait : 148 × 210 mm.
 * C'est un format standard, présent sur toutes les imprimantes, qui ne
 * demande ni papier personnalisé ni découpe après impression.
 */
export const CARNET_WIDTH_MM = 148;
export const CARNET_HEIGHT_MM = 210;
export const CARNET_PAGE_SIZE = "A5 portrait";

/** Nombre de lignes du registre de rendez-vous et maximum imprimé. */
export const CARNET_APPOINTMENT_ROWS = 18;
export const CARNET_MAX_APPOINTMENTS = CARNET_APPOINTMENT_ROWS;

/** Champs saisis sur le carnet, tels qu'enregistrés dans l'historique. */
export type CarnetFields = {
  prenoms: string;
  nom: string;
  birthYear: string;
  guardian: string;
  relation: "pere" | "mere" | "autre" | "";
  address: string;
  firstVisit: string;
};

/** Version enregistrée du carnet, pour que le médecin retrouve le dossier. */
export type CarnetSavedEntry = {
  id: string;
  createdAt: string;
  fields: CarnetFields;
};

/** Empreinte stable des champs, pour éviter d'enregistrer deux fois la même version. */
export function carnetFieldsKey(fields: CarnetFields): string {
  return JSON.stringify([
    fields.prenoms,
    fields.nom,
    fields.birthYear,
    fields.guardian,
    fields.relation,
    fields.address,
    fields.firstVisit,
  ]);
}

export type CarnetAppointment = {
  id: string;
  patient_name: string;
  appointment_date: string;
  appointment_time: string;
  motif: string | null;
  status: string;
};

export function normalizePatientName(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase("fr");
}

export function splitPatientName(value: string): { prenoms: string; nom: string } {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  return {
    prenoms: parts.length > 1 ? parts.slice(0, -1).join(" ") : "",
    nom: parts.length > 1 ? parts[parts.length - 1] : parts[0] ?? "",
  };
}

/** Année de naissance estimée à partir de l'âge (« 34 ans »), éditable ensuite. */
export function birthYearFromAge(age: string | null | undefined, now = new Date()): string {
  if (!age) return "";
  const match = age.match(/\d{1,3}/);
  if (!match) return "";
  const years = Number(match[0]);
  if (!Number.isInteger(years) || years <= 0 || years > 130) return "";
  return String(now.getFullYear() - years);
}

/** Date locale au format AAAA-MM-JJ (pas de décalage UTC). */
export function localDateIso(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Prochains rendez-vous planifiés d'un patient, du plus proche au plus lointain.
 * Le rapprochement se fait sur toutes les orthographes connues du nom
 * (le dossier patient agrège plusieurs graphies).
 */
export function upcomingAppointmentsFor(
  appointments: CarnetAppointment[],
  patientNames: string[],
  now = new Date(),
): CarnetAppointment[] {
  const aliases = new Set(patientNames.map(normalizePatientName).filter(Boolean));
  if (aliases.size === 0) return [];
  const today = localDateIso(now);
  return appointments
    .filter(
      (appointment) =>
        appointment.status === "planifie" &&
        appointment.appointment_date >= today &&
        aliases.has(normalizePatientName(appointment.patient_name)),
    )
    .sort((a, b) =>
      `${a.appointment_date}T${a.appointment_time}`.localeCompare(`${b.appointment_date}T${b.appointment_time}`),
    );
}

/** Date de première consultation : document le plus ancien du dossier. */
export function firstConsultationDate(documents: { date: string }[]): string {
  let oldest = "";
  for (const document of documents) {
    if (!document.date) continue;
    if (!oldest || document.date < oldest) oldest = document.date;
  }
  return oldest ? oldest.slice(0, 10) : "";
}

export function formatCarnetDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

export function formatCarnetTime(time: string): string {
  return time.slice(0, 5);
}
