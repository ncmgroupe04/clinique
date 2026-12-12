import type { DocumentDefinition } from "../types";
import { area, checks, legal, section, signature, text, CLINICAL_ROLES } from "./shared";

export const CERTIFICAT_DOCUMENTS: DocumentDefinition[] = [
  {
    code: "CERT-01",
    title: "Certificat d'arrêt de travail",
    shortTitle: "Arrêt de travail",
    category: "certificats",
    format: "A5",
    roles: CLINICAL_ROLES,
    keywords: ["certificat", "arrêt", "travail", "repos", "ITT"],
    description: "Repos médical prescrit à un patient.",
    numbered: true,
    blocks: [
      section("Arrêt de travail", [
        text("nombre_jours", "Nombre de jours"),
        text("date_debut", "À compter du"),
        text("date_reprise", "Reprise prévue le"),
        area("motif", "Motif médical (facultatif)", 1),
      ]),
      legal(
        "Je soussigné, Docteur, certifie avoir examiné ce jour le patient identifié ci-dessus et déclare que son état de santé nécessite un arrêt de travail, sauf complications.",
      ),
      legal("À remettre à l'intéressé. Fait pour servir et valoir ce que de droit."),
      signature(),
    ],
  },
  {
    code: "CERT-02",
    title: "Certificat d'hospitalisation",
    shortTitle: "Certificat d'hospitalisation",
    category: "certificats",
    format: "A5",
    roles: CLINICAL_ROLES,
    keywords: ["certificat", "hospitalisation", "attestation", "présence"],
    description: "Attestation de présence hospitalière.",
    numbered: true,
    blocks: [
      section("Hospitalisation", [
        text("date_entree", "Hospitalisé(e) depuis le"),
        text("date_sortie", "Jusqu'au"),
        text("service", "Service"),
      ]),
      legal(
        "Je soussigné, Docteur, certifie que le patient identifié ci-dessus est hospitalisé dans notre établissement pour la période indiquée.",
      ),
      legal("Fait pour servir et valoir ce que de droit."),
      signature(),
    ],
  },
  {
    code: "CERT-03",
    title: "Certificat médical initial (constatation de blessures)",
    shortTitle: "Certificat médical initial",
    category: "certificats",
    format: "A5",
    roles: CLINICAL_ROLES,
    keywords: ["certificat", "blessures", "ITT", "constat", "juridique"],
    description: "Constat objectif de lésions, sans interprétation juridique.",
    numbered: true,
    blocks: [
      section("Examen", [
        text("date_examen", "Date de l'examen"),
        text("heure_examen", "Heure"),
        text("piece_identite", "Pièce d'identité présentée"),
      ]),
      section("Lésions constatées", [area("description_lesions", "Description objective et détaillée", 8)]),
      section("Incapacité", [text("itt_jours", "ITT (jours)")]),
      legal("Certificat rédigé sans interprétation juridique. Remis en main propre à l'intéressé."),
      signature(),
    ],
  },
  {
    code: "CERT-04",
    title: "Certificat de décès",
    shortTitle: "Certificat de décès",
    category: "certificats",
    format: "A4",
    roles: CLINICAL_ROLES,
    keywords: ["décès", "certificat", "mort", "état civil"],
    description: "Constat médical de décès.",
    numbered: true,
    blocks: [
      section("Décès", [
        text("date_heure_deces", "Date et heure du décès"),
        text("lieu_deces", "Lieu"),
      ]),
      section("Causes", [
        area("cause_immediate", "Cause immédiate", 2),
        area("cause_principale", "Cause principale / état morbide initial", 2),
        area("causes_associees", "États associés", 2),
      ]),
      section("Circonstances", [
        checks("circonstances", "Circonstances", ["Naturelle", "Violente", "Suspecte", "Médico-légale"]),
      ]),
      legal("Le présent certificat est établi conformément à la réglementation en vigueur pour la déclaration de décès à l'état civil."),
      signature(),
    ],
  },
  {
    code: "CERT-05",
    title: "Certificat d'aptitude",
    shortTitle: "Certificat d'aptitude",
    category: "certificats",
    format: "A5",
    roles: CLINICAL_ROLES,
    keywords: ["aptitude", "visite médicale", "embauche", "sport", "école"],
    description: "Aptitude après visite médicale.",
    numbered: true,
    blocks: [
      section("Contexte", [text("motif", "Motif de la visite"), text("destination", "Destinataire (employeur, école, club…)")]),
      section("Conclusion", [
        checks("aptitude", "Conclusion", ["Apte", "Inapte temporaire", "Inapte définitif"]),
        area("observations", "Observations", 2),
      ]),
      legal("Fait pour servir et valoir ce que de droit."),
      signature(),
    ],
  },
];
