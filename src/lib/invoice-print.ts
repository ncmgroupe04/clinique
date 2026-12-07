import { formatCfa } from "./format";

export const AUTRES_CATEGORY_LABEL = "Autres";

export type InvoicePrintMode = "grouped" | "detailed";

export type InvoicePrintSourceItem = {
  id: string;
  care_name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  /** Libellé de catégorie résolu depuis le catalogue des soins. */
  category?: string | null;
  cotation?: string | null;
  indice?: string | null;
  texte_libre?: string | null;
  dents?: string | null;
};

export type InvoicePrintColumn = {
  key?: string;
  label: string;
  source: string;
  visible: boolean;
  span: number;
};

export type InvoicePrintSettings = {
  columns?: InvoicePrintColumn[] | null;
  merge_rows?: boolean;
  [key: string]: unknown;
};

export type InvoicePrintContext = {
  patientName: string;
  documentDate: string;
};

/** Tableau standard, identique à l'aperçu avant enregistrement. */
export const DEFAULT_INVOICE_COLUMNS: InvoicePrintColumn[] = [
  { key: "label", label: "Soin", source: "label", visible: true, span: 1 },
  { key: "date", label: "Date", source: "date", visible: true, span: 1 },
  { key: "cotation", label: "Cotation", source: "cotation", visible: true, span: 1 },
  { key: "quantite", label: "Qté", source: "quantite", visible: true, span: 1 },
  { key: "prix_unitaire", label: "Prix unit.", source: "prix_unitaire", visible: true, span: 1 },
  { key: "total", label: "Total", source: "total", visible: true, span: 1 },
];

/**
 * Facture simplifiée : le libellé de catégorie occupe les trois quarts de la
 * largeur, le montant le dernier quart.
 */
export const GROUPED_INVOICE_COLUMNS: InvoicePrintColumn[] = [
  { key: "label", label: "Catégorie de soins", source: "label", visible: true, span: 3 },
  { key: "total", label: "Montant", source: "total", visible: true, span: 1 },
];

const INVOICE_COLUMN_SOURCES = new Set([
  "patient",
  "date",
  "dents",
  "label",
  "designation",
  "texte",
  "cotation",
  "indice",
  "quantite",
  "prix_unitaire",
  "total",
]);

function safeInvoiceColumn(column: unknown): InvoicePrintColumn | null {
  if (!column || typeof column !== "object") return null;
  const raw = column as Partial<InvoicePrintColumn>;
  if (raw.visible !== true) return null;
  const source = typeof raw.source === "string" && INVOICE_COLUMN_SOURCES.has(raw.source) ? raw.source : "";
  return {
    key: typeof raw.key === "string" ? raw.key.slice(0, 40) : source,
    label: typeof raw.label === "string" ? raw.label.slice(0, 60) : "",
    source,
    visible: true,
    span: raw.span === 2 ? 2 : 1,
  };
}

export function resolveInvoiceColumns(settings: InvoicePrintSettings | null | undefined): InvoicePrintColumn[] {
  const configured = settings?.columns;
  const base =
    Array.isArray(configured) && configured.length > 0
      ? configured.map(safeInvoiceColumn).filter((column): column is InvoicePrintColumn => Boolean(column))
      : DEFAULT_INVOICE_COLUMNS;

  return base
    .filter((column) => column.visible && column.source !== "")
    .filter((column) => {
      // Les interrupteurs historiques restent actifs : masquer « Date »,
      // « Indice / Cotation », « Quantité » ou « Prix unitaire » retire la
      // colonne correspondante, même si elle figure dans la liste.
      if (column.source === "date" && settings?.show_date === false) return false;
      if ((column.source === "cotation" || column.source === "indice") && settings?.show_indice === false) return false;
      if (column.source === "quantite" && settings?.show_quantity === false) return false;
      if (column.source === "prix_unitaire" && settings?.show_unit_price === false) return false;
      return true;
    });
}

export function invoiceColumnValue(
  source: string,
  item: InvoicePrintSourceItem,
  context: InvoicePrintContext,
): string | number {
  switch (source) {
    case "patient":
      return context.patientName;
    case "date":
      return context.documentDate;
    case "dents":
      return item.dents || "—";
    case "label":
      return item.care_name || "—";
    // « Désignation » : la catégorie du soin (résolue depuis care_categories),
    // sinon le nom du soin. Le texte libre a sa propre colonne « Texte libre ».
    case "designation":
      return item.category?.trim() || item.care_name || "—";
    // « Texte libre » : la note saisie sur la ligne, sinon le nom du soin.
    case "texte":
      return item.texte_libre?.trim() || item.care_name || "—";
    case "cotation":
      return item.cotation || "—";
    case "indice":
      return item.indice || "—";
    case "quantite":
      return item.quantity;
    case "prix_unitaire":
      return formatCfa(item.unit_price);
    case "total":
      return formatCfa(item.line_total);
    default:
      return "";
  }
}

type InvoiceGroup = {
  label: string;
  total: number;
};

function groupByCategory(items: InvoicePrintSourceItem[]): InvoiceGroup[] {
  const groups: InvoiceGroup[] = [];
  const indexByKey = new Map<string, number>();

  for (const item of items) {
    const label = item.category?.trim() || AUTRES_CATEGORY_LABEL;
    const key = label.toLocaleLowerCase("fr");
    const existing = indexByKey.get(key);
    if (existing === undefined) {
      indexByKey.set(key, groups.length);
      groups.push({ label, total: item.line_total });
    } else {
      groups[existing].total += item.line_total;
    }
  }

  return groups;
}

/**
 * Construit la vue imprimée d'une facture.
 *
 * - `detailed` : toutes les lignes d'origine (aucune donnée n'est modifiée).
 * - `grouped` : une ligne par catégorie de soins, montant additionné. Les noms
 *   des soins et leurs prix unitaires ne sont pas imprimés.
 */
export function buildInvoicePrintView({
  items,
  columns,
  invoiceId,
  invoiceSubtotal,
  mode,
}: {
  items: InvoicePrintSourceItem[];
  columns: InvoicePrintColumn[];
  invoiceId: string;
  invoiceSubtotal: number;
  mode: InvoicePrintMode;
}): { items: InvoicePrintSourceItem[]; columns: InvoicePrintColumn[] } {
  if (mode === "detailed") return { items, columns };

  const groups = groupByCategory(items);
  const groupedTotal = groups.reduce((sum, group) => sum + group.total, 0);
  const difference = invoiceSubtotal - groupedTotal;
  if (difference !== 0 && groups.length > 0) {
    const last = groups[groups.length - 1];
    last.total = Math.max(0, last.total + difference);
  }

  return {
    items: groups.map((group, index) => ({
      id: `${invoiceId}-group-${index}`,
      care_name: group.label,
      quantity: 1,
      unit_price: group.total,
      line_total: group.total,
    })),
    columns: GROUPED_INVOICE_COLUMNS.map((column) => ({ ...column })),
  };
}
