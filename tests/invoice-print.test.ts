import { describe, expect, it } from "vitest";
import {
  buildInvoicePrintView,
  invoiceColumnValue,
  resolveInvoiceColumns,
  type InvoicePrintColumn,
  type InvoicePrintSettings,
  type InvoicePrintSourceItem,
} from "../src/lib/invoice-print";

// Données réelles de la facture 2026-0004 : six soins répartis dans les
// trois catégories de la structure (Diagnostic, Intervention, Produit).
const items: InvoicePrintSourceItem[] = [
  { id: "line-1", care_name: "àç_uy", quantity: 1, unit_price: 2000, line_total: 2000, category: "Diagnostic" },
  { id: "line-2", care_name: "r(ty", quantity: 1, unit_price: 1500, line_total: 1500, category: "Intervention" },
  { id: "line-3", care_name: "uytr", quantity: 1, unit_price: 500, line_total: 500, category: "Diagnostic" },
  { id: "line-4", care_name: "zsdft", quantity: 1, unit_price: 1000, line_total: 1000, category: "Intervention" },
  { id: "line-5", care_name: "yiip", quantity: 1, unit_price: 5000, line_total: 5000, category: "Produit" },
  { id: "line-6", care_name: "zedd", quantity: 1, unit_price: 4000, line_total: 4000, category: "Produit" },
];

const columns: InvoicePrintColumn[] = [
  { key: "quantite", label: "QTE", source: "quantite", visible: true, span: 1 },
  { key: "designations", label: "DESIGNATIONS", source: "texte", visible: true, span: 1 },
  { key: "prix_unitaire", label: "P. UNITAIRE", source: "prix_unitaire", visible: true, span: 1 },
  { key: "total", label: "P. TOTAL", source: "total", visible: true, span: 1 },
];

function groupedView(overrides: Partial<Parameters<typeof buildInvoicePrintView>[0]> = {}) {
  return buildInvoicePrintView({
    items,
    columns,
    invoiceId: "invoice-1",
    invoiceSubtotal: 14000,
    mode: "grouped",
    ...overrides,
  });
}

describe("buildInvoicePrintView en mode simplifié", () => {
  it("regroupe les soins par catégorie avec la somme des prix", () => {
    const result = groupedView();

    expect(result.items.map((item) => [item.care_name, item.line_total])).toEqual([
      ["Diagnostic", 2500],
      ["Intervention", 2500],
      ["Produit", 9000],
    ]);
  });

  it("n'imprime ni les noms des soins ni leurs prix individuels", () => {
    const result = groupedView();

    expect(result.items).toHaveLength(3);
    expect(result.items.map((item) => item.care_name)).not.toContain("àç_uy");
    expect(result.items.map((item) => item.care_name)).not.toContain("yiip");
    expect(result.items.map((item) => item.line_total)).not.toContain(2000);
    expect(result.items.map((item) => item.line_total)).not.toContain(1500);
    expect(result.items.map((item) => item.line_total)).not.toContain(5000);
    expect(result.items.map((item) => item.line_total)).not.toContain(4000);
  });

  it("n'affiche que les catégories réellement présentes dans la facture", () => {
    const result = groupedView({ items: items.slice(4), invoiceSubtotal: 9000 });

    expect(result.items.map((item) => item.care_name)).toEqual(["Produit"]);
    expect(result.items[0].line_total).toBe(9000);
  });

  it("classe un soin sans catégorie connue dans « Autres »", () => {
    const result = groupedView({
      items: [{ id: "free", care_name: "Soin libre", quantity: 1, unit_price: 700, line_total: 700 }],
      invoiceSubtotal: 700,
    });

    expect(result.items.map((item) => [item.care_name, item.line_total])).toEqual([["Autres", 700]]);
  });

  it("affiche les colonnes Prestation et Montant uniquement", () => {
    const result = groupedView();

    expect(result.columns.map((column) => column.source)).toEqual(["label", "total"]);
    expect(result.columns.some((column) => column.source === "prix_unitaire")).toBe(false);
    expect(result.columns.some((column) => column.source === "quantite")).toBe(false);
  });

  it("garantit que la somme des groupes égale le sous-total enregistré", () => {
    const result = groupedView({ invoiceSubtotal: 15000 });
    const printedTotal = result.items.reduce((sum, item) => sum + item.line_total, 0);

    expect(printedTotal).toBe(15000);
  });

  it("ne modifie jamais les lignes d'origine", () => {
    const original = structuredClone(items);
    groupedView();

    expect(items).toEqual(original);
  });
});

describe("buildInvoicePrintView en mode détaillé", () => {
  it("conserve toutes les lignes, les noms des soins et les colonnes", () => {
    const originalItems = structuredClone(items);
    const originalColumns = structuredClone(columns);
    const result = groupedView({ mode: "detailed" });

    expect(result.items).toEqual(originalItems);
    expect(result.items.map((item) => item.care_name)).toEqual([
      "àç_uy",
      "r(ty",
      "uytr",
      "zsdft",
      "yiip",
      "zedd",
    ]);
    expect(result.columns).toEqual(originalColumns);
    expect(items).toEqual(originalItems);
    expect(columns).toEqual(originalColumns);
  });
});

describe("resolveInvoiceColumns", () => {
  it("utilise les colonnes enregistrées du modèle", () => {
    const settings: InvoicePrintSettings = { columns };

    expect(resolveInvoiceColumns(settings)).toEqual(columns);
  });

  it("masque les colonnes invisibles", () => {
    const settings: InvoicePrintSettings = {
      columns: [
        { label: "QTE", source: "quantite", visible: true, span: 1 },
        { label: "CACHÉE", source: "texte", visible: false, span: 1 },
      ],
    };

    expect(resolveInvoiceColumns(settings).map((column) => column.label)).toEqual(["QTE"]);
  });

  it("revient au tableau standard quand aucun modèle n'est enregistré", () => {
    expect(resolveInvoiceColumns({}).map((column) => column.source)).toEqual([
      "label",
      "date",
      "cotation",
      "quantite",
      "prix_unitaire",
      "total",
    ]);
  });

  it("respecte les interrupteurs d'affichage des colonnes", () => {
    const settings: InvoicePrintSettings = {
      show_date: false,
      show_indice: false,
      show_quantity: false,
      show_unit_price: false,
    };

    expect(resolveInvoiceColumns(settings).map((column) => column.source)).toEqual(["label", "total"]);
  });
});

describe("invoiceColumnValue", () => {
  const context = { patientName: "f g", documentDate: "07/12/2026" };

  it("affiche le nom du soin dans une colonne Texte libre vide", () => {
    expect(invoiceColumnValue("texte", items[0], context)).toBe("àç_uy");
  });

  it("affiche le texte libre saisi quand il existe", () => {
    const item = { ...items[0], texte_libre: "Précision du praticien" };

    expect(invoiceColumnValue("texte", item, context)).toBe("Précision du praticien");
  });

  it("affiche le nom du soin pour la source Acte / soin", () => {
    expect(invoiceColumnValue("label", items[1], context)).toBe("r(ty");
  });

  it("affiche la catégorie du soin pour la source Désignation", () => {
    expect(invoiceColumnValue("designation", items[0], context)).toBe("Diagnostic");
    expect(invoiceColumnValue("designation", { ...items[0], texte_libre: "Note" }, context)).toBe("Diagnostic");
    expect(invoiceColumnValue("designation", { ...items[0], category: null }, context)).toBe("àç_uy");
  });

  it("affiche une valeur de repli pour un champ vide", () => {
    expect(invoiceColumnValue("cotation", items[0], context)).toBe("—");
  });
});
