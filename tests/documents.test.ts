import { describe, expect, it } from "vitest";
import { DOCUMENT_CATALOG, documentsForRole, getDocumentDefinition } from "../src/lib/documents/catalog";
import { DEFAULT_DOCUMENT_LAYOUT, resolveDocumentLayout } from "../src/lib/documents/layout";
import {
  contextPrefillValues,
  formatDocumentDate,
  patientPrefillValues,
  splitPatientName,
} from "../src/lib/documents/prefill";

describe("catalogue des documents", () => {
  it("utilise des codes uniques au format attendu", () => {
    const codes = DOCUMENT_CATALOG.map((doc) => doc.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) expect(code).toMatch(/^[A-Z]{3,4}-[0-9]{2}$/);
  });

  it("chaque modèle a un titre, des rôles et au moins un bloc", () => {
    for (const doc of DOCUMENT_CATALOG) {
      expect(doc.title.length).toBeGreaterThan(0);
      expect(doc.roles.length).toBeGreaterThan(0);
      expect(doc.blocks.length).toBeGreaterThan(0);
    }
  });

  it("chaque section a des champs aux clés uniques dans le document", () => {
    for (const doc of DOCUMENT_CATALOG) {
      const keys: string[] = [];
      for (const block of doc.blocks) {
        if (block.kind !== "section") continue;
        for (const field of block.fields) keys.push(field.key);
      }
      expect(new Set(keys).size, doc.code).toBe(keys.length);
    }
  });

  it("retrouve un document sans tenir compte de la casse ni des espaces", () => {
    expect(getDocumentDefinition(" med-03 ")?.code).toBe("MED-03");
    expect(getDocumentDefinition("inconnu")).toBeUndefined();
  });

  it("filtre les documents par rôle", () => {
    const cashier = documentsForRole("cashier").map((doc) => doc.code);
    expect(cashier).toContain("ADM-01");
    expect(cashier).not.toContain("MED-02");
    const doctor = documentsForRole("docteur").map((doc) => doc.code);
    expect(doctor).toContain("MED-02");
  });
});

describe("mise en page d'un document", () => {
  it("renvoie les valeurs par défaut sans personnalisation", () => {
    expect(resolveDocumentLayout(undefined)).toEqual(DEFAULT_DOCUMENT_LAYOUT);
    expect(resolveDocumentLayout({})).toEqual(DEFAULT_DOCUMENT_LAYOUT);
  });

  it("borne les valeurs et déduplique les blocs masqués", () => {
    const layout = resolveDocumentLayout({
      marginMm: 100,
      fontScale: -1,
      lineSpacingMm: "9",
      showLogo: false,
      hiddenBlocks: [-2, 3, 3, 500],
    });
    expect(layout.marginMm).toBe(20);
    expect(layout.fontScale).toBe(0.85);
    expect(layout.lineSpacingMm).toBe(9);
    expect(layout.showLogo).toBe(false);
    expect(layout.hiddenBlocks).toEqual([3]);
  });
});

describe("pré-remplissage", () => {
  it("sépare les prénoms du nom", () => {
    expect(splitPatientName("Moussa FALL")).toEqual({ prenoms: "Moussa", nom: "FALL" });
    expect(splitPatientName("Aminata Diallo Ndiaye")).toEqual({ prenoms: "Aminata Diallo", nom: "Ndiaye" });
    expect(splitPatientName("  ")).toEqual({ prenoms: "", nom: "" });
  });

  it("formate la date en jj/mm/aaaa", () => {
    expect(formatDocumentDate(new Date(2026, 0, 5))).toBe("05/01/2026");
  });

  it("injecte les données du patient sélectionné", () => {
    const values = patientPrefillValues({
      id: "p1",
      full_name: "Moussa FALL",
      phone: "77 000 00 00",
      patient_age: "42",
    });
    expect(values).toMatchObject({
      patient_nom: "FALL",
      patient_prenoms: "Moussa",
      patient_age: "42",
      patient_telephone: "77 000 00 00",
    });
  });

  it("prépare le contexte du document", () => {
    const values = contextPrefillValues({
      structure: { name: "Clinique Test", address: null, phone: null, headerText: null, logoUrl: null },
      doctor: { name: "Awa SOW", specialty: "Médecine générale", orderNumber: "1234" },
      city: "Dakar",
      date: new Date(2026, 11, 12),
    });
    expect(values).toMatchObject({
      date_document: "12/12/2026",
      ville: "Dakar",
      medecin_nom: "Awa SOW",
      medecin_specialite: "Médecine générale",
      medecin_numero_ordre: "1234",
      clinique_nom: "Clinique Test",
    });
  });
});
