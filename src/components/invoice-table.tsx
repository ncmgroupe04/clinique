import {
  invoiceColumnValue,
  type InvoicePrintColumn,
  type InvoicePrintContext,
  type InvoicePrintSourceItem,
} from "@/lib/invoice-print";

const RIGHT_ALIGNED_SOURCES = new Set(["quantite", "prix_unitaire", "total"]);
const CENTERED_SOURCES = new Set(["date", "cotation", "indice"]);

function alignmentClass(source: string): string {
  if (RIGHT_ALIGNED_SOURCES.has(source)) return "text-right";
  if (CENTERED_SOURCES.has(source)) return "text-center";
  return "text-left";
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
    <table className="w-full text-sm border-collapse">
      <thead>
        <tr className="border-b border-gray-400">
          {columns.map((column, index) => (
            <th
              key={`${column.key ?? column.source}-${index}`}
              className={`${alignmentClass(column.source)} py-1.5`}
              colSpan={column.span}
            >
              {column.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {items.map((item, rowIndex) => (
          <tr key={item.id} className="border-b border-gray-200">
            {columns.map((column, index) => {
              const merge = mergeRows && (column.source === "patient" || column.source === "date");
              if (merge && rowIndex > 0) return null;
              const emphasize = emphasizeLabels && index === 0;
              return (
                <td
                  key={`${column.key ?? column.source}-${index}`}
                  className={`${alignmentClass(column.source)} py-1.5 align-top${emphasize ? " font-semibold" : ""}`}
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
