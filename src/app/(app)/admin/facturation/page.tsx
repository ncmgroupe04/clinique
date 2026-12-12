import { connection } from "next/server";
import { requireRole } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { generatePlatformInvoices, markInvoicePaid } from "@/app/actions/platform";
import { runPlatformBillingAutomationForm, sendPlatformInvoiceReminder } from "@/app/actions/platform-billing-reminders";
import { startPlatformInvoicePaymentForm } from "@/app/actions/platform-payments";
import { applyPlatformCoupon, createPlatformCoupon, createPlatformCreditNote } from "@/app/actions/platform-coupons";
import ScreenHeader from "../../screen-header";
import { formatFcfa } from "@/lib/platform";
import { getCurrency } from "@/lib/platform-settings";
import SelectField from "@/components/select-field";

export default async function FacturationPage() {
  await connection();
  await requireRole("platform_admin");
  const supabase = createServiceClient();
  const [{ data: invoices }, { data: structures }, { data: coupons }, currency] = await Promise.all([
    supabase.from("platform_invoices").select("id, structure_id, period, amount, original_amount, discount_amount, vat_amount, vat_rate, status, issued_at, paid_at, due_at, invoice_number, payment_method, provider_reference, coupon_id").order("issued_at", { ascending: false }).limit(500),
    supabase.from("structures").select("id, name").order("name"),
    supabase.from("platform_coupons").select("id, code, discount_type, discount_value, active").order("code").limit(100),
    getCurrency(),
  ]);
  const names = new Map((structures ?? []).map((s) => [s.id as string, s.name as string]));
  const period = new Date().toISOString().slice(0, 7);
  const money = (value: number) => formatFcfa(value, currency);
  const total = (invoices ?? []).reduce((s, i) => s + (i.amount as number), 0);
  const paid = (invoices ?? []).filter((i) => i.status === "payee").reduce((s, i) => s + (i.amount as number), 0);
  const due = (invoices ?? []).filter((i) => i.status !== "payee").reduce((s, i) => s + (i.amount as number), 0);
  const vat = (invoices ?? []).reduce((s, i) => s + ((i.vat_amount as number | null) ?? 0), 0);

  return (
    <div className="flex flex-1 flex-col gap-[26px]">
      <ScreenHeader title="Facturation plateforme" subtitle="Factures mensuelles, TVA, remises, coupons, échéances, paiement, relances, avoirs, PDF." />

      <div className="card grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="text-center"><p className="text-[13px] font-semibold text-muted">Factures</p><p className="mt-1 text-xl font-extrabold">{invoices?.length ?? 0}</p></div>
        <div className="text-center"><p className="text-[13px] font-semibold text-muted">Total émis</p><p className="mt-1 text-xl font-extrabold">{money(total)}</p></div>
        <div className="text-center"><p className="text-[13px] font-semibold text-muted">Encaissé</p><p className="mt-1 text-xl font-extrabold text-accent">{money(paid)}</p></div>
        <div className="text-center"><p className="text-[13px] font-semibold text-muted">Restant / TVA</p><p className="mt-1 text-lg font-extrabold">{money(due)} · {money(vat)}</p></div>
      </div>

      <section className="card space-y-3">
        <form action={generatePlatformInvoices} className="flex flex-wrap items-end gap-3">
          <div><label className="lbl" htmlFor="period">Période (AAAA-MM)</label><input id="period" name="period" defaultValue={period} className="input" style={{ width: 180 }} pattern="\d{4}-\d{2}" required /></div>
          <button type="submit" className="btn-primary" style={{ height: 52, padding: "0 18px", borderRadius: 12, fontSize: 13 }}>Générer les factures du mois</button>
        </form>
        <form action={runPlatformBillingAutomationForm}><button type="submit" className="btn-secondary" style={{ height: 52 }}>Relances automatiques + échéances + expirations</button></form>
      </section>

      <section className="card overflow-x-auto">
        <table className="w-full min-w-[1100px] text-left text-sm">
          <thead className="text-xs uppercase text-muted"><tr className="border-b border-border"><th className="py-3 pr-3">N°</th><th className="py-3 pr-3">Structure</th><th className="py-3 pr-3">Période</th><th className="py-3 pr-3">Base / remise / TVA</th><th className="py-3 pr-3">Total</th><th className="py-3 pr-3">Statut</th><th className="py-3 pr-3">Échéance</th><th className="py-3 pr-3">Actions</th></tr></thead>
          <tbody>
            {(invoices ?? []).map((inv) => (
              <tr key={inv.id as string} className="border-b border-border last:border-0 align-top">
                <td className="py-3 pr-3 text-xs">{(inv.invoice_number as string | null) ?? "—"}</td>
                <td className="py-3 pr-3 font-semibold">{names.get(inv.structure_id as string) ?? "—"}</td>
                <td className="py-3 pr-3">{inv.period}</td>
                <td className="py-3 pr-3 text-xs">{money(((inv.original_amount as number | null) ?? (inv.amount as number)) - ((inv.discount_amount as number | null) ?? 0))} · -{money((inv.discount_amount as number | null) ?? 0)} · {money((inv.vat_amount as number | null) ?? 0)}</td>
                <td className="py-3 pr-3 font-bold">{money(inv.amount as number)}</td>
                <td className="py-3 pr-3"><span className={`cd ${inv.status === "payee" ? "" : "off"}`} style={{ width: 90 }}>{inv.status === "payee" ? "Payée" : "En attente"}</span></td>
                <td className="py-3 pr-3 text-xs text-muted">{inv.due_at ? new Date(inv.due_at as string).toLocaleDateString("fr-FR") : new Date(inv.issued_at as string).toLocaleDateString("fr-FR")}</td>
                <td className="py-3 pr-3"><div className="grid grid-cols-2 items-start gap-1.5">
                  <a href={`/admin/facturation/${inv.id}`} className="btn-secondary col-span-2" style={{ height: 32, padding: "0 10px", fontSize: 12 }}>Facture PDF / print</a>
                  {inv.status !== "payee" && <><form action={sendPlatformInvoiceReminder}><input type="hidden" name="id" value={inv.id as string} /><button type="submit" className="btn-secondary" style={{ height: 32, padding: "0 10px", fontSize: 12, width: "100%" }}>Relance</button></form><form action={startPlatformInvoicePaymentForm}><input type="hidden" name="id" value={inv.id as string} /><button type="submit" className="btn-secondary" style={{ height: 32, padding: "0 10px", fontSize: 12, width: "100%" }}>Payer Wave</button></form><form action={markInvoicePaid} className="col-span-2 grid grid-cols-2 gap-1"><input type="hidden" name="id" value={inv.id as string} /><input name="payment_method" className="input" style={{ height: 32 }} placeholder="méthode" /><input name="provider_reference" className="input" style={{ height: 32 }} placeholder="référence" /><label className="col-span-2 text-[10px]"><input type="checkbox" name="payment_verified" value="true" required /> paiement vérifié</label><button type="submit" className="col-span-2 text-xs font-semibold text-accent hover:underline">Marquer payée</button></form></>}
                  {!inv.coupon_id && inv.status !== "payee" && <form action={applyPlatformCoupon} className="col-span-2 flex gap-1"><input type="hidden" name="id" value={inv.id as string} /><input name="code" className="input min-w-0 flex-1" style={{ height: 32 }} placeholder="Coupon" /><button className="btn-secondary" type="submit" style={{ height: 32, padding: "0 8px", fontSize: 11 }}>OK</button></form>}
                  <form action={createPlatformCreditNote} className="col-span-2 grid grid-cols-2 gap-1"><input type="hidden" name="id" value={inv.id as string} /><input name="amount" type="number" min={1} className="input" style={{ height: 32 }} placeholder="Avoir montant" /><input name="reason" className="input" style={{ height: 32 }} placeholder="Motif avoir" /><label className="col-span-2 text-[10px]"><input type="checkbox" name="refund" value="true" /> remboursement</label><button className="btn-secondary col-span-2" type="submit" style={{ height: 32, padding: "0 8px", fontSize: 11 }}>Avoir</button></form>
                </div></td>
              </tr>
            ))}
            {!invoices?.length && <tr><td colSpan={8} className="py-8 text-center text-muted">Aucune facture générée.</td></tr>}
          </tbody>
        </table>
      </section>

      <section className="card">
        <h2 className="mb-3 font-extrabold">Coupons</h2>
        <form action={createPlatformCoupon} className="grid gap-2 sm:grid-cols-4"><input name="code" required minLength={3} className="input" placeholder="CODE" /><SelectField name="discount_type" options={[{ value: "percent", label: "%" }, { value: "amount", label: "montant" }]} /><input name="discount_value" type="number" min={0} required className="input" placeholder="Valeur" /><button type="submit" className="btn-secondary">Créer</button><input name="description" className="input sm:col-span-2" placeholder="Description" /><input name="max_uses" type="number" min={1} className="input" placeholder="Usages max" /><input name="expires_at" type="datetime-local" className="input" /></form>
        <div className="mt-3 flex flex-wrap gap-2">{(coupons ?? []).map((c) => <span key={c.id as string} className="rounded bg-bg px-2 py-1 text-xs"><b>{c.code as string}</b> {c.discount_value as number}{c.discount_type === "percent" ? "%" : ""}</span>)}</div>
      </section>
    </div>
  );
}
