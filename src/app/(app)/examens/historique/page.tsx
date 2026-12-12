import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import PlanLockNotice from "@/components/plan-lock-notice";
import { requireUser } from "@/lib/auth";
import { getStructurePlanName, hasPlanFeature } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";
import ModuleTabs from "@/components/module-tabs";
import DatePicker from "@/components/date-picker";
import SelectField from "@/components/select-field";
import ScreenHeader from "../../screen-header";
import HistoriqueExamensClient, { type ExamenRow } from "./historique-client";

type SearchParams = { q?: string | string[]; date?: string | string[]; status?: string | string[] };

/** Next peut renvoyer un tableau quand un paramètre est répété : on garde la 1re valeur. */
function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

export default async function HistoriqueExamensPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await connection();
  const user = await requireUser();
  if (user.role !== "structure_admin" && user.role !== "docteur") redirect("/tableau");
  if (!user.structureId) redirect("/tableau");
  if (!(await hasPlanFeature(user.structureId, "examens"))) {
    const planName = await getStructurePlanName(user.structureId);
    return <PlanLockNotice feature="examens" planName={planName} role={user.role} />;
  }

  const sp = await searchParams;
  const q = first(sp.q).slice(0, 100);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(first(sp.date)) ? first(sp.date) : "";
  const status = ["actif", "annule"].includes(first(sp.status)) ? first(sp.status) : "";
  const supabase = await createClient();

  let query = supabase
    .from("exam_requests")
    .select(
      "id, reference, patient_name, patient_age, created_at, status, cancel_reason, print_count, items:exam_request_items(label, sort_order)",
    )
    .eq("structure_id", user.structureId);

  if (status) {
    query = query.eq("status", status);
  }
  if (date) {
    query = query.gte("created_at", `${date}T00:00:00`).lte("created_at", `${date}T23:59:59`);
  }
  if (q) {
    const safe = q.replace(/[%,()\\]/g, " ").trim();
    if (safe) query = query.ilike("patient_name", `%${safe}%`);
  }

  const { data } = await query.order("created_at", { ascending: false }).limit(200);

  // Numéro attribué en base à la création : plus aucun recalcul à l'affichage.
  const rows = (data ?? []).map((row) => ({ ...row, number: row.reference ?? "—" })) as ExamenRow[];

  const { data: structure } = await supabase
    .from("structures")
    .select("name, address, phone, header_text, logo_path")
    .eq("id", user.structureId)
    .maybeSingle();

  const logoUrl = structure?.logo_path
    ? `/api/logo?path=${encodeURIComponent(structure.logo_path)}`
    : null;

  return (
    <div className="flex flex-1 flex-col gap-[26px]">
      <ScreenHeader title="Historique des examens" subtitle="Demandes d'examen déjà saisies dans cette structure.">
        <Link href="/examens" className="go" style={{ height: 48, padding: "0 20px", borderRadius: 14, fontSize: 14, width: "auto" }}>
          Nouvel examen
        </Link>
      </ScreenHeader>

      <ModuleTabs
        items={[
          { href: "/examens", label: "Examens" },
          { href: "/examens/historique", label: "Historique des examens" },
        ]}
      />

      <form method="GET" className="card grid grid-cols-1 gap-4 sm:grid-cols-[1.5fr_1fr_1fr_auto]">
        <input name="q" defaultValue={q} placeholder="Rechercher un patient" className="input" />
        <DatePicker name="date" defaultValue={date} ariaLabel="Date" />
        <SelectField
          name="status"
          options={[
            { value: "", label: "Tous les statuts" },
            { value: "actif", label: "Valide" },
            { value: "annule", label: "Annulée" },
          ]}
          defaultValue={status}
        />
        <button type="submit" className="btn-primary w-full px-6 sm:w-auto" style={{ height: 52, borderRadius: 14 }}>
          Filtrer
        </button>
      </form>

      <HistoriqueExamensClient rows={rows} structure={structure ?? null} logoUrl={logoUrl} />
    </div>
  );
}
