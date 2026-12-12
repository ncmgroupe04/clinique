import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import PlanLockNotice from "@/components/plan-lock-notice";
import { requireUser } from "@/lib/auth";
import { getStructurePlanName, hasPlanFeature } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";
import ScreenHeader from "../screen-header";
import ExamensClient from "./examens-client";

export default async function ExamensPage() {
  await connection();
  const user = await requireUser();
  if (user.role !== "structure_admin" && user.role !== "docteur") redirect("/tableau");
  if (!user.structureId) redirect("/tableau");
  if (!(await hasPlanFeature(user.structureId, "examens"))) {
    const planName = await getStructurePlanName(user.structureId);
    return <PlanLockNotice feature="examens" planName={planName} role={user.role} />;
  }

  const supabase = await createClient();
  const { data: structure } = await supabase
    .from("structures")
    .select("name, address, phone, header_text, logo_path")
    .eq("id", user.structureId)
    .single();

  const logoUrl = structure?.logo_path
    ? `/api/logo?path=${encodeURIComponent(structure.logo_path)}`
    : null;

  return (
    <div className="flex flex-1 flex-col gap-[26px]">
      <ScreenHeader title="Examens" subtitle="Saisissez ou dictez les examens demandés, puis imprimez en A4 ou A5.">
        <Link
          href="/examens/historique"
          className="btn-secondary"
          style={{ height: 48, padding: "0 20px", borderRadius: 14, fontSize: 14, width: "auto" }}
        >
          Historique des examens
        </Link>
      </ScreenHeader>
      <ExamensClient structure={structure ?? null} logoUrl={logoUrl} />
    </div>
  );
}
