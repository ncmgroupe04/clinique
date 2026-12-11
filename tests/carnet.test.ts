import { describe, expect, it } from "vitest";
import {
  birthYearFromAge,
  carnetFieldsKey,
  CARNET_APPOINTMENT_ROWS,
  CARNET_HEIGHT_MM,
  CARNET_MAX_APPOINTMENTS,
  CARNET_PAGE_SIZE,
  CARNET_WIDTH_MM,
  firstConsultationDate,
  formatCarnetDate,
  formatCarnetTime,
  localDateIso,
  normalizePatientName,
  splitPatientName,
  upcomingAppointmentsFor,
  type CarnetAppointment,
  type CarnetFields,
} from "@/lib/carnet";

const NOW = new Date(2026, 11, 11); // 11 décembre 2026

function appointment(patch: Partial<CarnetAppointment>): CarnetAppointment {
  return {
    id: "a",
    patient_name: "Aminata Diop",
    appointment_date: "2026-12-20",
    appointment_time: "09:30:00",
    motif: null,
    status: "planifie",
    ...patch,
  };
}

describe("carnet patient", () => {
  it("tient sur une feuille A5 portrait (148 × 210 mm)", () => {
    expect(CARNET_WIDTH_MM).toBe(148);
    expect(CARNET_HEIGHT_MM).toBe(210);
    expect(CARNET_PAGE_SIZE).toBe("A5 portrait");
    expect(CARNET_MAX_APPOINTMENTS).toBe(18);
    expect(CARNET_APPOINTMENT_ROWS).toBe(18);
  });

  it("détecte une modification du carnet sans dépendre de l'ordre des clés", () => {
    const fields: CarnetFields = {
      prenoms: "Aminata",
      nom: "Diop",
      birthYear: "1992",
      guardian: "Moussa Diop",
      relation: "pere",
      address: "Touba",
      firstVisit: "2026-01-05",
    };
    expect(carnetFieldsKey({ ...fields })).toBe(carnetFieldsKey(fields));
    expect(carnetFieldsKey({ ...fields, address: "Dakar" })).not.toBe(carnetFieldsKey(fields));
  });

  it("normalise les noms et les découpe", () => {
    expect(normalizePatientName("  Aminata   Diop ")).toBe("aminata diop");
    expect(splitPatientName("Aminata Diop")).toEqual({ prenoms: "Aminata", nom: "Diop" });
    expect(splitPatientName("Diop")).toEqual({ prenoms: "", nom: "Diop" });
  });

  it("estime l'année de naissance depuis l'âge", () => {
    expect(birthYearFromAge("34 ans", NOW)).toBe("1992");
    expect(birthYearFromAge("", NOW)).toBe("");
    expect(birthYearFromAge("inconnu", NOW)).toBe("");
  });

  it("formate la date locale sans décalage UTC", () => {
    expect(localDateIso(new Date(2026, 0, 5))).toBe("2026-01-05");
  });

  it("garde les prochains rendez-vous planifiés du patient, triés", () => {
    const rows = [
      appointment({ id: "futur-2", appointment_date: "2027-01-10", appointment_time: "11:00:00" }),
      appointment({ id: "futur-1", appointment_date: "2026-12-20", appointment_time: "09:30:00" }),
      appointment({ id: "passe", appointment_date: "2026-12-01" }),
      appointment({ id: "annule", status: "annule" }),
      appointment({ id: "autre-patient", patient_name: "Moussa Fall" }),
      appointment({ id: "autre-graphie", patient_name: "  aminata   DIOP " }),
    ];
    const result = upcomingAppointmentsFor(rows, ["Aminata Diop"], NOW);
    expect(result.map((r) => r.id)).toEqual(["futur-1", "autre-graphie", "futur-2"]);
  });

  it("accepte toutes les graphies connues du dossier", () => {
    const rows = [appointment({ id: "v1", patient_name: "Aminata Diop" }), appointment({ id: "v2", patient_name: "A. Diop" })];
    expect(upcomingAppointmentsFor(rows, ["Aminata Diop", "A. Diop"], NOW).map((r) => r.id)).toEqual(["v1", "v2"]);
  });

  it("prend la date du document le plus ancien comme première consultation", () => {
    expect(firstConsultationDate([{ date: "2026-05-02T10:00:00Z" }, { date: "2025-11-20T08:00:00Z" }])).toBe("2025-11-20");
    expect(firstConsultationDate([])).toBe("");
  });

  it("formate les dates et heures du carnet", () => {
    expect(formatCarnetDate("2026-12-20")).toBe("20/12/2026");
    expect(formatCarnetTime("09:30:00")).toBe("09:30");
  });
});
