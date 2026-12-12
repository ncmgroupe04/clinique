import type { Role } from "@/lib/auth";

export type DocumentCategory = "admission" | "medical" | "soins" | "certificats" | "paramedical";

export type DocumentFormat = "A4" | "A5" | "A4-paysage";

export type DocumentFieldType = "text" | "textarea" | "checkbox" | "checkboxes";

export type DocumentField = {
  key: string;
  label: string;
  type?: DocumentFieldType;
  /** Nombre de lignes pointillées pour un texte libre. */
  lines?: number;
  /** Options d'une case à cocher multiple. */
  options?: string[];
  hint?: string;
};

export type DocumentTableColumn = {
  key: string;
  label: string;
  width?: string;
};

export type DocumentBlock =
  | { kind: "section"; title: string; fields: DocumentField[]; optional?: boolean }
  | {
      kind: "table";
      key: string;
      title?: string;
      columns: DocumentTableColumn[];
      rows: number;
      optional?: boolean;
    }
  | {
      kind: "vitals";
      key: string;
      title?: string;
      days?: number;
      parameters?: string[];
      optional?: boolean;
    }
  | { kind: "legal"; text: string }
  | { kind: "signature"; label?: string; second?: string };

export type DocumentDefinition = {
  code: string;
  title: string;
  shortTitle: string;
  category: DocumentCategory;
  format: DocumentFormat;
  /** Rôles autorisés à générer le document. */
  roles: Role[];
  keywords: string[];
  description: string;
  /** Titre imprimé sur le document (par défaut : shortTitle). */
  paperTitle?: string;
  paperSubtitle?: string;
  /** Duplicata possible (IPM / assurance). */
  duplicate?: boolean;
  /** Numérotation séquentielle obligatoire. */
  numbered?: boolean;
  blocks: DocumentBlock[];
};

export type DocumentLayout = {
  marginMm: number;
  fontScale: number;
  lineSpacingMm: number;
  showLogo: boolean;
  showPatientBox: boolean;
  duplicate: boolean;
  /** Index des blocs optionnels masqués. */
  hiddenBlocks: number[];
};

export type DocumentValue = string | string[];

export type DocumentValues = Record<string, DocumentValue>;

export type DocumentStructure = {
  name: string;
  address: string | null;
  phone: string | null;
  headerText: string | null;
  logoUrl: string | null;
};

export type DocumentDoctor = {
  name: string;
  specialty?: string;
  orderNumber?: string;
};

export const CATEGORY_LABELS: Record<DocumentCategory, string> = {
  admission: "Accueil & Caisse",
  medical: "Consultation & Médecin",
  soins: "Soins & Maternité",
  certificats: "Certificats",
  paramedical: "Laboratoire & Imagerie",
};
