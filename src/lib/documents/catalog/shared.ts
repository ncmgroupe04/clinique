import type { Role } from "@/lib/auth";
import type {
  DocumentBlock,
  DocumentField,
  DocumentTableColumn,
} from "../types";

export const text = (key: string, label: string): DocumentField => ({ key, label });
export const area = (key: string, label: string, lines = 3): DocumentField => ({
  key,
  label,
  type: "textarea",
  lines,
});
export const check = (key: string, label: string): DocumentField => ({ key, label, type: "checkbox" });
export const checks = (key: string, label: string, options: string[]): DocumentField => ({
  key,
  label,
  type: "checkboxes",
  options,
});
export const col = (key: string, label: string, width?: string): DocumentTableColumn => ({ key, label, width });

export const section = (title: string, fields: DocumentField[], optional = false): DocumentBlock => ({
  kind: "section",
  title,
  fields,
  optional,
});
export const table = (
  key: string,
  title: string | undefined,
  columns: DocumentTableColumn[],
  rows: number,
  optional = false,
): DocumentBlock => ({ kind: "table", key, title, columns, rows, optional });
export const vitals = (
  key: string,
  title: string,
  days: number,
  parameters: string[],
  optional = false,
): DocumentBlock => ({ kind: "vitals", key, title, days, parameters, optional });
export const legal = (value: string): DocumentBlock => ({ kind: "legal", text: value });
export const signature = (label = "Signature et cachet du médecin", second?: string): DocumentBlock => ({
  kind: "signature",
  label,
  second,
});

export const CLINICAL_ROLES: Role[] = ["structure_admin", "docteur"];
export const DESK_ROLES: Role[] = ["structure_admin", "cashier"];
export const ALL_ROLES: Role[] = ["structure_admin", "docteur", "cashier"];
