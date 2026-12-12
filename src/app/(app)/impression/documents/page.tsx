import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import PlanLockNotice from "@/components/plan-lock-notice";
import { requireUser } from "@/lib/auth";
import { DOCUMENT_CATALOG } from "@/lib/documents/catalog";
import { getStructurePlanName, hasPlanFeature } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";
import ScreenHeader from "../../screen-header";
import DocumentsSettingsClient from "./documents-settings-client";

export default async function ImpressionDocumentsPage() {
  await connection();
  const user = await requireUser();
  if (user.role !== "structure_admin" || !user.structureId) redirect("/tableau");
  if (!(await hasPlanFeature(user.structureId, "documents"))) {
    const planName = await getStructurePlanName(user.structureId);
    return <PlanLockNotice feature="documents" planName={planName} role={user.role} />;
  }

  const supabase = await createClient();
  const [{ data: structure }, { data: overrides }, { data: permissions }] = await Promise.all([
    supabase
      .from("structures")
      .select("name, address, phone, header_text, logo_path")
      .eq("id", user.structureId)
      .maybeSingle(),
    supabase.from("document_template_overrides").select("code, layout").eq("structure_id", user.structureId),
    supabase
      .from("document_role_permissions")
      .select("code, role, allowed")
      .eq("structure_id", user.structureId),
  ]);
  if (!structure) redirect("/tableau");

  const overrideMap = Object.fromEntries((overrides ?? []).map((row) => [row.code as string, row.layout]));

  return (
    <div className="flex flex-1 flex-col gap-[26px]">
      <ScreenHeader
        title="Configuration impression · Documents"
        subtitle="Retravaillez la mise en page de chaque modèle, ou revenez au standard."
      />
      <Link href="/impression" className="text-[12px] font-bold text-accent">
        ← Retour à la configuration d&apos;impression
      </Link>
      <DocumentsSettingsClient
        structure={{
          name: structure.name ?? "Clinique",
          address: structure.address,
          phone: structure.phone,
          headerText: structure.header_text,
          logoUrl: structure.logo_path ? `/api/logo?path=${encodeURIComponent(structure.logo_path)}` : null,
        }}
        documents={DOCUMENT_CATALOG}
        overrides={overrideMap}
        permissions={(permissions ?? []) as { code: string; role: "docteur" | "cashier"; allowed: boolean }[]}
      />
    </div>
  );
}
