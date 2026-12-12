export const PLAN_FEATURES = [
  { value: "tickets", label: "Création de tickets" },
  { value: "factures", label: "Factures" },
  { value: "soins", label: "Catalogue des soins" },
  { value: "patients", label: "Dossiers patients" },
  { value: "agenda", label: "Agenda / rendez-vous" },
  { value: "examens", label: "Examens médicaux" },
  { value: "carnet", label: "Carnet patient" },
  { value: "documents", label: "Documents médicaux" },
  { value: "tarifs", label: "Modification des tarifs" },
  { value: "historique", label: "Historique et caisse" },
  { value: "impression_thermique", label: "Impression thermique 80/58 mm" },
  { value: "impression_a6", label: "Impression A6" },
  { value: "utilisateurs", label: "Gestion des utilisateurs" },
  { value: "reglages", label: "Réglages de la structure" },
  { value: "abonnement", label: "Espace abonnement" },
] as const;

/**
 * Vrai si la formule contient la fonctionnalité.
 * `null` / `undefined` = aucune formule limitante (essai, formule illimitée) :
 * tout est autorisé. Un tableau vide n'autorise rien.
 */
export function planIncludesFeature(
  features: string[] | null | undefined,
  feature: string,
): boolean {
  if (features === null || features === undefined) return true;
  return features.includes(feature);
}