import type { Role } from "@/lib/auth";
import type { DocumentDefinition } from "../types";
import { PREFILL_KEYS } from "../prefill";
import { ADMISSION_DOCUMENTS } from "./admission";
import { MEDICAL_DOCUMENTS } from "./medical";
import { SOINS_DOCUMENTS } from "./soins";
import { CERTIFICAT_DOCUMENTS } from "./certificats";
import { PARAMEDICAL_DOCUMENTS } from "./paramedical";

export const DOCUMENT_CATALOG: DocumentDefinition[] = [
  ...ADMISSION_DOCUMENTS,
  ...MEDICAL_DOCUMENTS,
  ...SOINS_DOCUMENTS,
  ...CERTIFICAT_DOCUMENTS,
  ...PARAMEDICAL_DOCUMENTS,
];

export function getDocumentDefinition(code: string): DocumentDefinition | undefined {
  const normalized = code.trim().toUpperCase();
  return DOCUMENT_CATALOG.find((doc) => doc.code === normalized);
}

export function canRoleUseDocument(role: Role, definition: DocumentDefinition): boolean {
  return definition.roles.includes(role);
}

export type DocumentRolePermission = { code: string; role: Role; allowed: boolean };

/** Rôle effectif : personnalisation de la structure si elle existe, sinon défaut. */
export function isDocumentRoleAllowed(
  definition: DocumentDefinition,
  role: Role,
  permissions: DocumentRolePermission[] = [],
): boolean {
  if (role === "structure_admin" || role === "platform_admin") {
    return definition.roles.includes(role);
  }
  const override = permissions.find((entry) => entry.code === definition.code && entry.role === role);
  if (override) return override.allowed;
  return definition.roles.includes(role);
}

export function documentsForRole(
  role: Role,
  permissions: DocumentRolePermission[] = [],
): DocumentDefinition[] {
  return DOCUMENT_CATALOG.filter((doc) => isDocumentRoleAllowed(doc, role, permissions));
}

/** Index des blocs qu'un modèle peut légitimement masquer (facultatifs uniquement). */
export function optionalBlockIndexes(definition: DocumentDefinition): Set<number> {
  const indexes = new Set<number>();
  definition.blocks.forEach((block, index) => {
    if ("optional" in block && block.optional) indexes.add(index);
  });
  return indexes;
}

/** Clés de valeurs acceptées pour un document : champs du modèle + contexte patient. */
export function allowedValueKeys(definition: DocumentDefinition): Set<string> {
  const keys = new Set<string>(PREFILL_KEYS);
  for (const block of definition.blocks) {
    if (block.kind === "section") {
      for (const field of block.fields) keys.add(field.key);
    } else if (block.kind === "table" || block.kind === "vitals") {
      keys.add(block.key);
    }
  }
  return keys;
}
