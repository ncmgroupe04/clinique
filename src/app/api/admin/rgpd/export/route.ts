import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/audit";
import { z } from "zod";

type Section = { table: string; data: unknown[]; error: string | null };

async function buildExport(id: string) {
  const supabase = createServiceClient();

  const safe = async (table: string, columns = "*", query?: { column: string; ids: string[] }): Promise<Section> => {
    if (query && query.ids.length === 0) return { table, data: [], error: null };
    try {
      let q = supabase.from(table).select(columns);
      if (query) q = q.in(query.column, query.ids);
      else q = q.eq("structure_id", id);
      const { data, error } = await q.limit(5000);
      if (error) {
        console.error("rgpd_export_section", { table, code: error.code ?? "unknown" });
        return { table, data: [], error: "Section indisponible." };
      }
      return { table, data: data ?? [], error: null };
    } catch {
      console.error("rgpd_export_section", { table, code: "exception" });
      return { table, data: [], error: "Section indisponible." };
    }
  };

  const { data: structure, error: structureError } = await supabase.from("structures").select("*").eq("id", id).maybeSingle();
  if (structureError) throw new Error("RGPD structure read failed");
  if (!structure) return null;

  const baseSections = await Promise.all([
    safe("profiles"),
    safe("tickets"),
    safe("invoices"),
    safe("cares"),
    safe("prescriptions"),
    safe("patients"),
    safe("appointments"),
    safe("support_tickets"),
    safe("audit_log"),
  ]);

  const invoiceRows = (baseSections.find((s) => s.table === "invoices")?.data ?? []) as { id: string }[];
  const invoiceIds = invoiceRows.map((i) => i.id).filter(Boolean);
  const prescriptionRows = (baseSections.find((s) => s.table === "prescriptions")?.data ?? []) as { id: string }[];
  const prescriptionIds = prescriptionRows.map((p) => p.id).filter(Boolean);
  const supportRows = (baseSections.find((s) => s.table === "support_tickets")?.data ?? []) as { id: string }[];
  const supportIds = supportRows.map((s) => s.id).filter(Boolean);

  // Requêtes liées : pas de `structure_id` sur ces tables, join via les ids parents.
  let platformInvoiceIds: string[] = [];
  try {
    const { data, error } = await supabase.from("platform_invoices").select("id").eq("structure_id", id).limit(5000);
    if (error) console.error("rgpd_export_section", { table: "platform_invoices", code: error.code ?? "unknown" });
    platformInvoiceIds = (data ?? []).map((p) => p.id as string).filter(Boolean);
  } catch {
    console.error("rgpd_export_section", { table: "platform_invoices", code: "exception" });
  }

  const relatedSections = await Promise.all([
    safe("invoice_items", "*", { column: "invoice_id", ids: invoiceIds }),
    safe("prescription_items", "*", { column: "prescription_id", ids: prescriptionIds }),
    safe("support_messages", "*", { column: "ticket_id", ids: supportIds }),
    safe("platform_credit_notes", "*", { column: "invoice_id", ids: platformInvoiceIds }),
  ]);

  return {
    generated_at: new Date().toISOString(),
    structure,
    sections: [...baseSections, ...relatedSections],
  };
}

function exportResponse(payload: NonNullable<Awaited<ReturnType<typeof buildExport>>>, id: string) {
  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename=structure-${id}-rgpd.json`,
    },
  });
}

function idFrom(request: Request): string | null {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  return z.string().uuid().safeParse(id).success ? id : null;
}

async function recordExport(userId: string, structureId: string) {
  const supabase = createServiceClient();
  const inserted = await supabase.from("rgpd_requests").insert({ structure_id: structureId, requested_by: userId, kind: "export", status: "done" });
  if (inserted.error) console.error("rgpd_request_insert", { code: inserted.error.code ?? "unknown" });
  await logAudit({ structureId, userId, action: "rgpd_structure_exported", details: { structure_id: structureId } });
}

// GET : téléchargement pur, sans mutation. POST : téléchargement + audit + CSRF.
export async function GET(request: Request) {
  await requireRole("platform_admin");
  const id = idFrom(request);
  if (!id) return NextResponse.json({ error: "Structure invalide." }, { status: 400 });
  try {
    const payload = await buildExport(id);
    if (!payload) return NextResponse.json({ error: "Structure introuvable." }, { status: 404 });
    return exportResponse(payload, id);
  } catch {
    console.error("rgpd_export_failed", { code: "exception" });
    return NextResponse.json({ error: "Export indisponible." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await requireRole("platform_admin");
  const id = idFrom(request);
  if (!id) return NextResponse.json({ error: "Structure invalide." }, { status: 400 });
  try {
    const payload = await buildExport(id);
    if (!payload) return NextResponse.json({ error: "Structure introuvable." }, { status: 404 });
    await recordExport(user.id, id);
    return exportResponse(payload, id);
  } catch {
    console.error("rgpd_export_failed", { code: "exception" });
    return NextResponse.json({ error: "Export indisponible." }, { status: 500 });
  }
}
