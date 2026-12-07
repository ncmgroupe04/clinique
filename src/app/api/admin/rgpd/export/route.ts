import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/audit";
import { z } from "zod";

export async function GET(request: Request) {
  const user = await requireRole("platform_admin");
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "Structure invalide." }, { status: 400 });

  const supabase = createServiceClient();
  const safe = async (table: string, columns = "*") => {
    try {
      const { data, error } = await supabase.from(table).select(columns).eq("structure_id", id).limit(5000);
      return { table, data: data ?? [], error: error?.message ?? null };
    } catch (e) {
      return { table, data: [], error: e instanceof Error ? e.message : "error" };
    }
  };

  const { data: structure } = await supabase.from("structures").select("*").eq("id", id).maybeSingle();
  if (!structure) return NextResponse.json({ error: "Structure introuvable." }, { status: 404 });

  const sections = await Promise.all([
    safe("profiles"),
    safe("tickets"), safe("invoices"), safe("invoice_items", "*"), safe("cares"),
    safe("prescriptions"), safe("prescription_items"), safe("patients"), safe("appointments"),
    safe("support_tickets"), safe("support_messages"), safe("audit_log"), safe("platform_credit_notes"),
  ]);

  // invoice_items n'a pas structure_id : export ciblé séparé.
  const invoiceItemsIndex = sections.findIndex((s) => s.table === "invoice_items");
  const { data: invoiceRows } = await supabase.from("invoices").select("id").eq("structure_id", id);
  const invoiceIds = (invoiceRows ?? []).map((i) => i.id as string);
  if (invoiceItemsIndex >= 0 && invoiceIds.length) {
    const { data } = await supabase.from("invoice_items").select("*").in("invoice_id", invoiceIds).limit(5000);
    sections[invoiceItemsIndex].data = data ?? [];
    sections[invoiceItemsIndex].error = null;
  }

  const prescriptionItemsIndex = sections.findIndex((s) => s.table === "prescription_items");
  const { data: prescriptionRows } = await supabase.from("prescriptions").select("id").eq("structure_id", id);
  const prescriptionIds = (prescriptionRows ?? []).map((p) => p.id as string);
  if (prescriptionItemsIndex >= 0 && prescriptionIds.length) {
    const { data } = await supabase.from("prescription_items").select("*").in("prescription_id", prescriptionIds).limit(5000);
    sections[prescriptionItemsIndex].data = data ?? [];
    sections[prescriptionItemsIndex].error = null;
  }

  const supportMessagesIndex = sections.findIndex((s) => s.table === "support_messages");
  const { data: supportRows } = await supabase.from("support_tickets").select("id").eq("structure_id", id);
  const supportIds = (supportRows ?? []).map((s) => s.id as string);
  if (supportMessagesIndex >= 0 && supportIds.length) {
    const { data } = await supabase.from("support_messages").select("*").in("ticket_id", supportIds).limit(5000);
    sections[supportMessagesIndex].data = data ?? [];
    sections[supportMessagesIndex].error = null;
  }

  await supabase.from("rgpd_requests").insert({ structure_id: id, requested_by: user.id, kind: "export", status: "done" });
  await logAudit({ structureId: id, userId: user.id, action: "rgpd_structure_exported", details: { structure_id: id } });

  const payload = { generated_at: new Date().toISOString(), structure, sections };
  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename=structure-${id}-rgpd.json` },
  });
}
