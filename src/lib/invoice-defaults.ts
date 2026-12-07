/**
 * Tableau de facturation standard imposé aux NOUVELLES structures.
 * Les structures déjà inscrites conservent leur modèle existant : ce modèle
 * n'est écrit qu'au moment de la création d'une structure.
 */
export const STANDARD_INVOICE_SETTINGS = {
  title: "Facture",
  number_prefix: "",
  show_date: true,
  show_indice: true,
  show_quantity: true,
  show_unit_price: true,
  show_discount: true,
  show_advance: true,
  show_stamp: true,
  show_logo: true,
  doctor_name: "",
  practice_line: "",
  intro_text: "",
  legal_footer: "",
  merge_rows: true,
  columns: [
    { key: "label", label: "Soin", source: "label", visible: true, span: 1 },
    { key: "date", label: "Date", source: "date", visible: true, span: 1 },
    { key: "cotation", label: "Cotation", source: "cotation", visible: true, span: 1 },
    { key: "quantite", label: "Qté", source: "quantite", visible: true, span: 1 },
    { key: "prix_unitaire", label: "Prix unit.", source: "prix_unitaire", visible: true, span: 1 },
    { key: "total", label: "Total", source: "total", visible: true, span: 1 },
  ],
  extra_rows: [],
} as const;
