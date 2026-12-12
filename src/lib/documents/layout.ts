import type { DocumentLayout } from "./types";

export const DEFAULT_DOCUMENT_LAYOUT: DocumentLayout = {
  marginMm: 12,
  fontScale: 1,
  lineSpacingMm: 8,
  showLogo: true,
  showPatientBox: true,
  duplicate: false,
  hiddenBlocks: [],
};

/** Fusionne la personnalisation enregistrée avec les valeurs par défaut, en bornant tout. */
export function resolveDocumentLayout(override: unknown): DocumentLayout {
  const raw = (override ?? {}) as Partial<Record<keyof DocumentLayout, unknown>>;
  const num = (value: unknown, fallback: number, min: number, max: number) => {
    const n = typeof value === "number" ? value : Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  const bool = (value: unknown, fallback: boolean) =>
    typeof value === "boolean" ? value : fallback;

  const hidden = Array.isArray(raw.hiddenBlocks)
    ? [...new Set(raw.hiddenBlocks.filter((v): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 200))]
    : [];

  return {
    marginMm: num(raw.marginMm, DEFAULT_DOCUMENT_LAYOUT.marginMm, 8, 20),
    fontScale: num(raw.fontScale, DEFAULT_DOCUMENT_LAYOUT.fontScale, 0.85, 1.2),
    lineSpacingMm: num(raw.lineSpacingMm, DEFAULT_DOCUMENT_LAYOUT.lineSpacingMm, 6, 12),
    showLogo: bool(raw.showLogo, DEFAULT_DOCUMENT_LAYOUT.showLogo),
    showPatientBox: bool(raw.showPatientBox, DEFAULT_DOCUMENT_LAYOUT.showPatientBox),
    duplicate: bool(raw.duplicate, DEFAULT_DOCUMENT_LAYOUT.duplicate),
    hiddenBlocks: hidden,
  };
}

export function isCustomizedLayout(override: unknown): boolean {
  if (!override || typeof override !== "object") return false;
  return Object.keys(override as Record<string, unknown>).length > 0;
}
