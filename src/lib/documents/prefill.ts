import type { DocumentDoctor, DocumentStructure, DocumentValues } from "./types";

export type PrefillPatient = {
  id: string;
  full_name: string;
  phone: string | null;
  patient_age: string | null;
};

export function splitPatientName(value: string): { nom: string; prenoms: string } {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { nom: "", prenoms: "" };
  if (parts.length === 1) return { nom: parts[0], prenoms: "" };
  return { nom: parts[parts.length - 1], prenoms: parts.slice(0, -1).join(" ") };
}

export function formatDocumentDate(date: Date): string {
  const d = String(date.getDate()).padStart(2, "0");
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${d}/${m}/${date.getFullYear()}`;
}

/** Valeurs communes à tous les documents (date, ville, médecin connecté). */
export function contextPrefillValues({
  structure,
  doctor,
  city,
  date = new Date(),
}: {
  structure: DocumentStructure | null;
  doctor: DocumentDoctor | null;
  city?: string;
  date?: Date;
}): DocumentValues {
  return {
    date_document: formatDocumentDate(date),
    ville: city ?? "",
    medecin_nom: doctor?.name ?? "",
    medecin_specialite: doctor?.specialty ?? "",
    medecin_numero_ordre: doctor?.orderNumber ?? "",
    clinique_nom: structure?.name ?? "",
  };
}

/** Valeurs de pré-remplissage issues du dossier patient sélectionné. */
export function patientPrefillValues(patient: PrefillPatient | null): DocumentValues {
  if (!patient) {
    return {
      patient_nom: "",
      patient_prenoms: "",
      patient_age: "",
      patient_telephone: "",
      patient_dossier: "",
    };
  }
  const { nom, prenoms } = splitPatientName(patient.full_name);
  return {
    patient_nom: nom,
    patient_prenoms: prenoms,
    patient_age: patient.patient_age ?? "",
    patient_telephone: patient.phone ?? "",
    patient_dossier: "",
  };
}

/** Clés alimentées par le contexte ou le dossier patient, hors champs du catalogue. */
export const PREFILL_KEYS = [
  "date_document",
  "ville",
  "medecin_nom",
  "medecin_specialite",
  "medecin_numero_ordre",
  "clinique_nom",
  "patient_nom",
  "patient_prenoms",
  "patient_age",
  "patient_sexe",
  "patient_telephone",
  "patient_dossier",
  "prise_en_charge",
] as const;
