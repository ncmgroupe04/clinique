import { redirect } from "next/navigation";
import { connection } from "next/server";
import PlanLockNotice from "@/components/plan-lock-notice";
import { requireUser } from "@/lib/auth";
import { documentsForRole } from "@/lib/documents/catalog";
import { getStructurePlanName, hasPlanFeature } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";
import ScreenHeader from "../screen-header";
import DocumentsClient from "./documents-client";

export default async function DocumentsPage() {
  await connection();
  const user = await requireUser();
  if (!user.structureId) redirect("/tableau");
  if (!(await hasPlanFeature(user.structureId, "documents"))) {
    const planName = await getStructurePlanName(user.structureId);
    return <PlanLockNotice feature="documents" planName={planName} role={user.role} />;
  }

  const supabase = await createClient();
  const { data: permissions } = await supabase
    .from("document_role_permissions")
    .select("code, role, allowed")
    .eq("structure_id", user.structureId);

  const documents = documentsForRole(user.role, permissions ?? []).map((doc) => ({
    code: doc.code,
    title: doc.title,
    shortTitle: doc.shortTitle,
    category: doc.category,
    format: doc.format,
    description: doc.description,
    keywords: doc.keywords,
  }));

  return (
    <div className="flex flex-1 flex-col gap-[26px]">
      <ScreenHeader
        title="Documents"
        subtitle="Imprimez un document vierge ou remplissez-le depuis le dossier patient."
      />
      <DocumentsClient documents={documents} />
    </div>
  );
}
