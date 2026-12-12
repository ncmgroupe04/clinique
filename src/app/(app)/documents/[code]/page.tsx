import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import PlanLockNotice from "@/components/plan-lock-notice";
import { requireUser } from "@/lib/auth";
import { getDocumentDefinition, isDocumentRoleAllowed } from "@/lib/documents/catalog";
import { resolveDocumentLayout } from "@/lib/documents/layout";
import { getStructurePlanName, hasPlanFeature } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";
import ScreenHeader from "../../screen-header";
import DocumentFiller from "./document-filler";

export default async function DocumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ mode?: string | string[] }>;
}) {
  await connection();
  const user = await requireUser();
  if (!user.structureId) redirect("/tableau");
  if (!(await hasPlanFeature(user.structureId, "documents"))) {
    const planName = await getStructurePlanName(user.structureId);
    return <PlanLockNotice feature="documents" planName={planName} role={user.role} />;
  }

  const { code } = await params;
  const definition = getDocumentDefinition(code);
  if (!definition) notFound();

  const mode = (await searchParams).mode === "vierge" ? "vierge" : "rempli";

  const supabase = await createClient();
  const [{ data: structure }, { data: override }, { data: permissions }] = await Promise.all([
    supabase
      .from("structures")
      .select("name, address, phone, header_text, logo_path")
      .eq("id", user.structureId)
      .maybeSingle(),
    supabase
      .from("document_template_overrides")
      .select("layout")
      .eq("structure_id", user.structureId)
      .eq("code", definition.code)
      .maybeSingle(),
    supabase
      .from("document_role_permissions")
      .select("code, role, allowed")
      .eq("structure_id", user.structureId)
      .eq("code", definition.code),
  ]);

  // Le propriétaire peut accorder ou révoquer l'accès d'un rôle à ce document.
  if (!isDocumentRoleAllowed(definition, user.role, permissions ?? [])) notFound();

  // La liste des patients n'est utile qu'en mode rempli (minimisation).
  const patients =
    mode === "rempli"
      ? ((await supabase
          .from("patients")
          .select("id, full_name, phone, patient_age")
          .eq("structure_id", user.structureId)
          .order("created_at", { ascending: false })
          .limit(100)).data ?? [])
      : [];

  if (!structure) redirect("/tableau");

  const resolved = resolveDocumentLayout(override?.layout);
  const layout = definition.duplicate ? resolved : { ...resolved, duplicate: false };

  return (
    <div className="flex flex-1 flex-col gap-[26px]">
      <ScreenHeader title={definition.shortTitle} subtitle={definition.description} />
      <DocumentFiller
        definition={definition}
        structure={{
          name: structure.name ?? "Clinique",
          address: structure.address,
          phone: structure.phone,
          headerText: structure.header_text,
          logoUrl: structure.logo_path ? `/api/logo?path=${encodeURIComponent(structure.logo_path)}` : null,
        }}
        layout={layout}
        patients={patients ?? []}
        doctorName={user.fullName ?? ""}
        initialMode={mode}
      />
    </div>
  );
}
