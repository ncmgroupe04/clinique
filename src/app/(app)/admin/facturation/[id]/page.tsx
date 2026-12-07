import { notFound } from "next/navigation";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { getCurrency, getPlatformName } from "@/lib/platform-settings";
import { amountToFrenchWords } from "@/lib/amount-in-words";
import PrintPageButton from "@/components/print-page-button";

function money(value: number, currency: string) { return `${value.toLocaleString("fr-FR")} ${currency}`; }

export default async function PlatformInvoicePrintPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  await requireRole("platform_admin");
  const { id } = await params;
  const supabase = createServiceClient();
  const [{ data: invoice }, platformName, currency] = await Promise.all([
    supabase.from("platform_invoices").select("*").eq("id", id).maybeSingle(),
    getPlatformName(), getCurrency(),
  ]);
  if (!invoice) notFound();

  const { data: structure } = await supabase.from("structures").select("name, address, phone, contact_email, billing_name, billing_address").eq("id", invoice.structure_id).maybeSingle();
  const originalAmount = (invoice.original_amount as number | null) ?? (invoice.amount as number);
  const discountAmount = (invoice.discount_amount as number | null) ?? 0;
  const vatAmount = (invoice.vat_amount as number | null) ?? 0;
  const vatRate = (invoice.vat_rate as number | null) ?? 0;
  const base = Math.max(0, originalAmount - discountAmount);
  const invoiceNumber = (invoice.invoice_number as string | null) ?? `INV-${invoice.period}-${String(invoice.id).slice(0, 8)}`;

  return (
    <div className="min-h-screen bg-white p-8 text-black print:p-0">
      <div className="no-print mb-4 flex justify-end gap-2"><a className="btn-secondary" href={`/admin/facturation/${id}`}>Retour</a><PrintPageButton /></div>
      <article className="mx-auto max-w-[800px]">
        <style>{`@page { size: A4; margin: 12mm; } @media print { .no-print { display:none !important; } }`}</style>
        <header className="mb-6 flex items-start justify-between border-b-2 border-black pb-4"><div><h1 className="text-2xl font-extrabold">{platformName}</h1><p className="text-xs">Facture plateforme</p></div><div className="text-right"><p className="font-bold">{invoiceNumber}</p><p className="text-sm">Période : {invoice.period as string}</p><p className="text-sm">Émise : {new Date(invoice.issued_at as string).toLocaleDateString("fr-FR")}</p>{invoice.due_at && <p className="text-sm">Échéance : {new Date(invoice.due_at as string).toLocaleDateString("fr-FR")}</p>}</div></header>
        <section className="mb-5"><h2 className="font-bold">Client</h2><p>{(invoice.billing_name as string | null) ?? structure?.billing_name ?? structure?.name ?? "—"}</p><p className="whitespace-pre-line text-sm">{(invoice.billing_address as string | null) ?? structure?.billing_address ?? structure?.address ?? ""}</p>{(structure?.contact_email || structure?.phone) && <p className="text-sm">{[structure?.contact_email, structure?.phone].filter(Boolean).join(" · ")}</p>}</section>
        <table className="w-full border-collapse border border-black text-sm"><thead><tr className="bg-gray-100"><th className="border border-black p-2 text-left">Désignation</th><th className="border border-black p-2">Période</th><th className="border border-black p-2 text-right">Montant</th></tr></thead><tbody><tr><td className="border border-black p-2">Abonnement {platformName}</td><td className="border border-black p-2 text-center">{invoice.period}</td><td className="border border-black p-2 text-right">{money(originalAmount, currency)}</td></tr></tbody></table>
        <div className="ml-auto mt-4 w-full max-w-sm space-y-1 text-sm"><div className="flex justify-between"><span>Sous-total</span><span>{money(originalAmount, currency)}</span></div><div className="flex justify-between"><span>Remise</span><span>-{money(discountAmount, currency)}</span></div><div className="flex justify-between"><span>Base imposable</span><span>{money(base, currency)}</span></div><div className="flex justify-between"><span>TVA {vatRate}%</span><span>{money(vatAmount, currency)}</span></div><div className="flex justify-between border-t border-black pt-2 font-extrabold" style={{ fontSize: 16 }}><span>Total</span><span>{money(invoice.amount as number, currency)}</span></div></div>
        <p className="mt-5 text-sm italic">Cette présente facture est arrêtée à la somme de : <strong>{amountToFrenchWords(invoice.amount as number, currency === "F CFA" ? "franc CFA" : currency)}</strong></p>
        <p className="mt-2 text-xs">Statut : {invoice.status === "payee" ? "Payée" : "En attente"}{invoice.paid_at ? ` · payée le ${new Date(invoice.paid_at as string).toLocaleDateString("fr-FR")}` : ""}</p>
        <div className="no-print mt-8"><PrintPageButton label="Print" /></div>
      </article>
    </div>
  );
}
