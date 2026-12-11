import { describe, expect, it } from "vitest";
import {
  groupDictatedMedications,
  medicationSearchTerm,
  parseDictatedMedication,
  pickBestMedication,
  scoreMedication,
} from "@/lib/medication-dictation";

describe("médicament dicté", () => {
  it("sépare le nom de la posologie et de la durée", () => {
    expect(parseDictatedMedication("Paracétamol 500 un comprimé trois fois par jour pendant cinq jours")).toEqual({
      name: "Paracétamol 500",
      dose: "1×3/jour",
      duration: "5 jours",
      quantity: null,
    });
  });

  it("comprend la prise en gélules matin et soir", () => {
    const parsed = parseDictatedMedication("Amoxicilline 1 g deux gélules matin et soir pendant 7 jours");
    expect(parsed.name).toBe("Amoxicilline 1 g");
    expect(parsed.dose).toBe("2 gélules matin et soir");
    expect(parsed.duration).toBe("7 jours");
  });

  it("comprend une injection par jour", () => {
    const parsed = parseDictatedMedication("Insuline une injection par jour");
    expect(parsed.name).toBe("Insuline");
    expect(parsed.dose).toBe("1 injection/jour");
  });

  it("comprend le besoin et la quantité", () => {
    const parsed = parseDictatedMedication("Ibuprofène 400 si besoin quantité 20");
    expect(parsed.name).toBe("Ibuprofène 400");
    expect(parsed.dose).toBe("Selon besoin");
    expect(parsed.quantity).toBe("20");
  });

  it("garde le nom seul quand aucune posologie n'est dictée", () => {
    expect(parseDictatedMedication("Ventoline")).toEqual({
      name: "Ventoline",
      dose: null,
      duration: null,
      quantity: null,
    });
  });
});

describe("découpage des médicaments dictés", () => {
  it("ne coupe pas la posologie introduite par une virgule", () => {
    expect(
      groupDictatedMedications(
        "Paracétamol virgule un comprimé le soir virgule Amoxicilline virgule deux gélules matin et soir",
      ),
    ).toEqual(["Paracétamol un comprimé le soir", "Amoxicilline deux gélules matin et soir"]);
  });

  it("accepte les virgules réelles", () => {
    expect(groupDictatedMedications("NFS, paracétamol, ibuprofène")).toHaveLength(3);
  });
});

const paracetamol500 = { id: "a", dci: "Paracétamol", brand: "Doliprane", dosage: "500 mg" };
const paracetamol1g = { id: "b", dci: "Paracétamol", brand: "Efferalgan", dosage: "1 g" };
const amoxicilline = { id: "c", dci: "Amoxicilline", brand: "Clamoxyl", dosage: "500 mg" };

describe("rapprochement avec la base", () => {
  it("retire le dosage avant d'interroger la base", () => {
    expect(medicationSearchTerm("Paracétamol 500")).toBe("Paracétamol");
    expect(medicationSearchTerm("Amoxicilline 1 g")).toBe("Amoxicilline");
    expect(medicationSearchTerm("Acide folique 5 mg")).toBe("Acide folique");
  });

  it("retrouve le médicament même avec un nom approximatif", () => {
    expect(pickBestMedication("paracetamol 500", [paracetamol1g, paracetamol500])?.id).toBe("a");
    expect(pickBestMedication("amoxiciline", [paracetamol500, amoxicilline])?.id).toBe("c");
  });

  it("préfère le dosage dicté", () => {
    expect(pickBestMedication("paracétamol 1 g", [paracetamol500, paracetamol1g])?.id).toBe("b");
  });

  it("n'invente pas de correspondance", () => {
    expect(pickBestMedication("aspirine", [paracetamol500, amoxicilline])).toBeNull();
    expect(scoreMedication("aspirine", paracetamol500)).toBeLessThan(50);
  });
});
