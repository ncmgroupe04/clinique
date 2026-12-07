import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { formatCfa, formatDateTime } from "@/lib/format";
import PrintButton from "./print-button";
import Link from "next/link";
import EncaisserButton from "@/app/(app)/encaisser-button";
import CancelInvoiceButton from "./cancel-button";
import {
  buildInvoicePrintView,
  resolveInvoiceColumns,
  type InvoicePrintSettings,
  type InvoicePrintSourceItem,
} from "@/lib/invoice-print";
import InvoicePrintTable from "@/components/invoice-table";
import AmountInWordsText from "@/components/amount-in-words-text";

export default async function FactureDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ print?: string | string[] }>;
}) {
  await connection();
  const user = await requireUser();
  if (user.role !== "structure_admin" && user.role !== "cashier" && user.role !== "platform_admin") {
    redirect("/tableau");
  }
  const { id } = await params;
  const printMode = (await searchParams).print === "detailed" ? "detailed" : "grouped";

  const supabase = await createClient();
  const { data: invoice } = await supabase
    .from("invoices")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!invoice) notFound();

  const { data: items } = await supabase
    .from("invoice_items")
    .select("*")
    .eq("invoice_id", id);

  const { data: structure } = await supabase
    .from("structures")
    .select("*")
    .eq("id", invoice.structure_id)
    .maybeSingle();

  const { data: template } = await supabase
    .from("print_templates")
    .select("header_text, footer_text, settings")
    .eq("structure_id", invoice.structure_id)
    .eq("kind", "facture")
    .maybeSingle();

  let invoiceSettings: Record<string, unknown> = {};
  if (invoice.template_id) {
    const { data: t } = await supabase
      .from("invoice_templates")
      .select("settings")
      .eq("id", invoice.template_id)
      .eq("structure_id", invoice.structure_id)
      .maybeSingle();
    invoiceSettings = (t?.settings as Record<string, unknown>) ?? {};
  } else {
    const { data: t } = await supabase
      .from("invoice_templates")
      .select("settings")
      .eq("structure_id", invoice.structure_id)
      .eq("is_default", true)
      .maybeSingle();
    invoiceSettings = (t?.settings as Record<string, unknown>) ?? {};
  }

  const tpl = {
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
    ...(template?.settings ?? {}),
    ...invoiceSettings,
  } as {
    title: string;
    number_prefix: string;
    show_date: boolean;
    show_indice: boolean;
    show_quantity: boolean;
    show_unit_price: boolean;
    show_discount: boolean;
    show_advance: boolean;
    show_stamp: boolean;
    show_logo: boolean;
    doctor_name: string;
    practice_line: string;
    intro_text: string;
    legal_footer: string;
  };
  const numberLabel = `${tpl.number_prefix}${invoice.year}-${String(invoice.number).padStart(4, "0")}`;

  // La catégorie n'est pas stockée sur invoice_items : on la résout depuis le
  // catalogue de la structure, ce qui fonctionne aussi pour les factures déjà
  // enregistrées. Le caissier peut lire care_categories (migration 0057), mais
  // on garde le client service filtré par structure pour être indépendant de
  // l'ordre d'application des migrations.
  const admin = createServiceClient();
  const [{ data: cares }, { data: categories }] = await Promise.all([
    supabase
      .from("cares")
      .select("name, category")
      .eq("structure_id", invoice.structure_id),
    admin
      .from("care_categories")
      .select("slug, name")
      .eq("structure_id", invoice.structure_id),
  ]);

  const categoryLabelBySlug = new Map<string, string>();
  for (const category of categories ?? []) {
    categoryLabelBySlug.set(category.slug, category.name);
  }
  const categoryByCareName = new Map<string, string>();
  for (const care of cares ?? []) {
    const slug = care.category?.trim();
    if (!slug) continue;
    const label = categoryLabelBySlug.get(slug) ?? slug;
    const key = care.name.trim().toLocaleLowerCase("fr");
    if (!categoryByCareName.has(key)) categoryByCareName.set(key, label);
  }

  const rawItems: InvoicePrintSourceItem[] = (items ?? []).map((item) => ({
    ...item,
    category: categoryByCareName.get((item.care_name ?? "").trim().toLocaleLowerCase("fr")) ?? null,
  }));
  const printSettings = {
    ...(template?.settings ?? {}),
    ...invoiceSettings,
  } as InvoicePrintSettings;
  const columns = resolveInvoiceColumns(printSettings);
  const printView = buildInvoicePrintView({
    items: rawItems,
    columns,
    invoiceId: invoice.id,
    invoiceSubtotal: invoice.subtotal,
    mode: printMode,
  });

  const logoUrl = structure?.logo_path
    ? `/api/logo?path=${encodeURIComponent(structure.logo_path)}`
    : null;

  return (
    <div className="space-y-4">
      <style>{`
        @page { size: A4 portrait; margin: 12mm; }
        @media print {
          body { background: #fff; }
          .no-print { display: none !important; }
          .facture-print { color: #000; background: #fff; font-family: Arial, Helvetica, sans-serif; }
          .facture-print * { color: #000; }
        }
      `}</style>
      <div className="no-print flex items-center justify-between">
        <h1 className="scr-title">{`${tpl.title} ${numberLabel}`}</h1>
        <Link href="/factures" className="btn-secondary">← Retour</Link>
      </div>

      <div className="facture-print card mx-auto" style={{ maxWidth: "210mm", fontFamily: "Arial, Helvetica, sans-serif" }}>
        <div className="text-center mb-3">
          {logoUrl && tpl.show_logo && <img src={logoUrl} alt="Logo" style={{ maxHeight: 70, maxWidth: 180, objectFit: "contain", margin: "0 auto 8px" }} />}
          <p className="font-bold text-lg leading-tight">{structure?.name}</p>
          {structure?.address && <p className="text-xs leading-tight">{structure.address}</p>}
          {structure?.phone && <p className="text-xs leading-tight">Tél. {structure.phone}</p>}
          {structure?.header_text && <p className="text-xs leading-tight mt-1">{structure.header_text}</p>}
          {template?.header_text?.trim() && <p className="text-xs leading-tight mt-1">{template.header_text}</p>}
          {tpl.doctor_name?.trim() && <p className="text-xs leading-tight mt-1 font-bold">{tpl.doctor_name}</p>}
          {tpl.practice_line?.trim() && <p className="text-xs leading-tight">{tpl.practice_line}</p>}
        </div>
        <div className="border-t border-dashed border-gray-400 my-2" />
        <p className="text-center font-bold" style={{ fontSize: "20px" }}>
          {`${tpl.title || "Facture"} ${numberLabel}`}
        </p>
        {invoice.print_count > 0 && (
          <p className="text-center font-bold text-red-600" style={{ fontSize: "14px" }}>DUPLICATA</p>
        )}
        <p className="text-xs text-center mt-1">{formatDateTime(invoice.created_at)}</p>
        {tpl.intro_text?.trim() && (
          <p className="mt-2 text-xs italic leading-relaxed">{tpl.intro_text}</p>
        )}
        <div className="border-t border-dashed border-gray-400 my-2" />
        <p className="text-sm"><span className="font-bold">Patient :</span> {invoice.patient_name}</p>
        <div className="border-t border-dashed border-gray-400 my-2" />
        {printMode === "grouped" && (
          <p className="mb-1 text-[11px] uppercase tracking-wide text-gray-600">
            Montants regroupés par catégorie de soins
          </p>
        )}
        <InvoicePrintTable
          columns={printView.columns}
          items={printView.items}
          context={{
            patientName: invoice.patient_name,
            documentDate: new Date(invoice.created_at).toLocaleDateString("fr-FR"),
          }}
          mergeRows={printMode === "detailed" && Boolean((printSettings as { merge_rows?: boolean }).merge_rows)}
          emphasizeLabels={printMode === "grouped"}
        />
        <div className="border-t border-dashed border-gray-400 my-2" />
        <div className="text-sm space-y-1">
          <div className="flex justify-between"><span>Sous-total</span><span>{formatCfa(invoice.subtotal)}</span></div>
          {tpl.show_discount && <div className="flex justify-between"><span>Remise</span><span>−{formatCfa(invoice.discount)}</span></div>}
          <div className="flex justify-between font-bold" style={{ fontSize: "16px" }}><span>Total</span><span>{formatCfa(invoice.total)}</span></div>
          {tpl.show_advance && <div className="flex justify-between"><span>Avance</span><span>{formatCfa(invoice.advance)}</span></div>}
          <div className="flex justify-between font-bold" style={{ fontSize: "16px" }}><span>Reste à payer</span><span>{formatCfa(invoice.remaining)}</span></div>
        </div>
        {(((invoiceSettings.extra_rows as unknown[] | undefined) ?? []).filter((line): line is string => typeof line === "string" && line.trim().length > 0)).map((line, i) => (
          <p key={i} className="mt-2 text-xs italic"><AmountInWordsText text={line} amount={invoice.total} /></p>
        ))}
        {tpl.legal_footer?.trim() && (
          <div className="mt-4 border-t border-dashed border-gray-400 pt-2 text-center text-[10px] leading-relaxed whitespace-pre-line">
            <AmountInWordsText text={tpl.legal_footer} amount={invoice.total} />
          </div>
        )}
        <div className="border-t border-dashed border-gray-400 my-2" />
        <div className="flex justify-between items-end text-xs mt-4">
          <span>{template?.footer_text?.trim() || "Merci de votre visite."}</span>
          {tpl.show_stamp && (
            <span className="w-[120px] border-t border-black pt-1 text-center">Cachet / Signature</span>
          )}
        </div>
      </div>

      <div className="no-print mx-auto w-full max-w-[210mm] space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-center">
          <div className="flex justify-center sm:justify-start">
            {invoice.status === "actif" &&
              (user.role === "structure_admin" || invoice.created_by === user.id) && (
                <CancelInvoiceButton invoiceId={invoice.id} />
              )}
          </div>
          <div className="flex justify-center">
            {printMode === "detailed" ? (
              <Link href="?print=grouped" className="btn-secondary w-full" style={{ height: 52, borderRadius: 14, fontSize: 15 }}>
                Revenir à la facture simplifiée
              </Link>
            ) : (
              <Link href="?print=detailed" className="btn-secondary w-full" style={{ height: 52, borderRadius: 14, fontSize: 15 }}>
                Facture interne détaillée
              </Link>
            )}
          </div>
          <div className="flex justify-center sm:justify-end">
            <PrintButton invoiceId={invoice.id} />
          </div>
        </div>
        {invoice.status === "actif" && invoice.remaining > 0 && (
          <div className="flex justify-center">
            <EncaisserButton documentType="facture" documentId={invoice.id} remaining={invoice.remaining} />
          </div>
        )}
        <p className="text-xs text-[#4B5F6B] text-center">
          {invoice.status === "annule" ? "Facture annulée" : "Papier : A4"}
        </p>
      </div>
    </div>
  );
}
