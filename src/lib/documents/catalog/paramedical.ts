import type { DocumentDefinition } from "../types";
import { area, check, checks, col, section, signature, table, text, CLINICAL_ROLES, DESK_ROLES } from "./shared";

export const PARAMEDICAL_DOCUMENTS: DocumentDefinition[] = [
  {
    code: "PAR-01",
    title: "Bon de prélèvement / demande d'analyse",
    shortTitle: "Bon de prélèvement",
    category: "paramedical",
    format: "A5",
    roles: CLINICAL_ROLES,
    keywords: ["laboratoire", "prélèvement", "analyse", "sang", "urine"],
    description: "Accompagne l'échantillon envoyé au laboratoire.",
    blocks: [
      section("Prélèvement", [
        checks("type_prelevement", "Type", ["Sang", "Urine", "Selles", "Crachat", "Autre"]),
        check("a_jeun", "À jeun"),
        text("heure_prelevement", "Heure du prélèvement"),
      ]),
      section("Examens demandés", [area("examens", "Liste des examens", 4)]),
      section("Renseignements cliniques", [area("renseignements_cliniques", "Renseignements cliniques", 2)]),
      signature("Signature du préleveur"),
    ],
  },
  {
    code: "PAR-02",
    title: "Compte rendu de résultat biologique",
    shortTitle: "Résultat biologique",
    category: "paramedical",
    format: "A4",
    roles: DESK_ROLES,
    keywords: ["laboratoire", "résultat", "biologie", "analyse"],
    description: "Résultats d'analyses avec valeurs usuelles.",
    blocks: [
      section("Examens", [text("type_prelevement", "Type de prélèvement"), text("heure_prelevement", "Heure du prélèvement")]),
      table(
        "resultats",
        "Résultats",
        [
          col("examen", "Examen", "34%"),
          col("resultat", "Résultat", "18%"),
          col("unite", "Unité", "14%"),
          col("valeurs_usuelles", "Valeurs usuelles", "34%"),
        ],
        22,
      ),
      section("Conclusion", [area("conclusion", "Conclusion / remarques", 2)]),
      signature("Signature du biologiste"),
    ],
  },
  {
    code: "PAR-03",
    title: "Compte rendu d'imagerie",
    shortTitle: "Compte rendu imagerie",
    category: "paramedical",
    format: "A4",
    roles: CLINICAL_ROLES,
    keywords: ["imagerie", "radiologie", "échographie", "scanner", "compte rendu"],
    description: "Interprétation d'un examen d'imagerie.",
    blocks: [
      section("Examen", [text("examen_realise", "Examen réalisé"), text("indication", "Indication")]),
      section("Technique", [area("technique", "Technique / protocole", 2)]),
      section("Résultats", [area("resultats", "Résultats", 8)]),
      section("Conclusion", [area("conclusion", "Conclusion", 3)]),
      signature("Signature du radiologue"),
    ],
  },
];
