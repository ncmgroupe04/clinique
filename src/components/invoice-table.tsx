import {
  invoiceColumnValue,
  type InvoicePrintColumn,
  type InvoicePrintContext,
  type InvoicePrintSourceItem,
} from "@/lib/invoice-print";

const RIGHT_ALIGNED_SOURCES = new Set(["prix_unitaire", "total"]);
const CENTERED_SOURCES = new Set(["quantite", "date", "cotation", "indice"]);

function alignmentClass(source: string): string {
  if (CENTERED_SOURCES.has(source)) return "text-center";
  if (RIGHT_ALIGNED_SOURCES.has(source)) return "text-right";
  return "text-left";
}

/**
 * Largeur des colonnes numériques. Les montants restent lisibles même à
 * 7 chiffres : largeur minimale (1 %) et pas de retour à la ligne. La
 * quantité est fixée à 100 px (moitié de sa largeur précédente). La colonne
 * Désignation récupère tout l'espace restant.
 */
function numericCellStyle(source: string) {
  if (source === "quantite") return { width: "100px", whiteSpace: "nowrap" } as const;
  if (source !== "prix_unitaire" && source !== "total") return undefined;
  return { width: "1%", whiteSpace: "nowrap" } as const;
}

/**
 * Tableau d'impression commun à l'aperçu avant enregistrement et à la facture
 * enregistrée. C'est ce composant unique qui garantit que les deux vues sont
 * identiques, colonne par colonne.
 */
export default function InvoicePrintTable({
  columns,
  items,
  context,
  mergeRows = false,
  emphasizeLabels = false,
}: {
  columns: InvoicePrintColumn[];
  items: InvoicePrintSourceItem[];
  context: InvoicePrintContext;
  mergeRows?: boolean;
  emphasizeLabels?: boolean;
}) {
  return (
    <table className="w-full border-collapse border border-gray-500 text-sm">
      <thead>
        <tr>
          {columns.map((column, index) => (
            <th
              key={`${column.key ?? column.source}-${index}`}
              className="border border-gray-400 px-2 py-1.5 text-center font-bold"
              style={numericCellStyle(column.source)}
              colSpan={column.span}
            >
              {column.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {items.map((item, rowIndex) => (
          <tr key={item.id}>
            {columns.map((column, index) => {
              const merge = mergeRows && (column.source === "patient" || column.source === "date");
              if (merge && rowIndex > 0) return null;
              const emphasize = emphasizeLabels && index === 0;
              return (
                <td
                  key={`${column.key ?? column.source}-${index}`}
                  className={`${alignmentClass(column.source)} border border-gray-300 px-2 py-1.5 align-top${emphasize ? " font-semibold" : ""}`}
                  style={numericCellStyle(column.source)}
                  colSpan={column.span}
                  rowSpan={merge ? items.length : 1}
                >
                  {invoiceColumnValue(column.source, item, context)}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
