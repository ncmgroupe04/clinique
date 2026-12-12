import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import ModuleTabs from "@/components/module-tabs";
import DatePicker from "@/components/date-picker";
import SelectField from "@/components/select-field";
import ScreenHeader from "../../screen-header";
import HistoriqueOrdonnancesClient, { type OrdonnanceRow } from "./historique-client";

type SearchParams = { q?: string; date?: string; status?: string };

export default async function HistoriqueOrdonnancesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await connection();
  const user = await requireUser();
  if (user.role !== "structure_admin" && user.role !== "docteur") redirect("/tableau");
  if (!user.structureId) redirect("/tableau");

  const sp = await searchParams;
  const supabase = await createClient();

  let query = supabase
    .from("prescriptions")
    .select(
      "id, patient_name, patient_age, created_at, status, cancel_reason, print_count, items:prescription_items(label, posology, duration_days, quantity, sort_order)",
    )
    .eq("structure_id", user.structureId);

  if (sp.status === "actif" || sp.status === "annule") {
    query = query.eq("status", sp.status);
  }
  if (sp.date) {
    query = query.gte("created_at", `${sp.date}T00:00:00`).lte("created_at", `${sp.date}T23:59:59`);
  }
  if (sp.q?.trim()) {
    const safe = sp.q.trim().replace(/[%,()\\]/g, " ").slice(0, 100);
    if (safe) query = query.ilike("patient_name", `%${safe}%`);
  }

  const { data } = await query.order("created_at", { ascending: false }).limit(200);

  // Reproduit le numéro affiché à la création : rang dans la journée + année.
  // Les ordonnances ne pouvant pas être supprimées, le rang reste stable.
  const { data: allPrescriptions } = await supabase
    .from("prescriptions")
    .select("id, created_at")
    .eq("structure_id", user.structureId)
    .order("created_at", { ascending: true });

  const counters = new Map<string, number>();
  const references = new Map<string, string>();
  for (const p of allPrescriptions ?? []) {
    const day = String(p.created_at).slice(0, 10);
    const n = (counters.get(day) ?? 0) + 1;
    counters.set(day, n);
    references.set(p.id, `${String(n).padStart(3, "0")}/${new Date(p.created_at).getFullYear()}`);
  }
  const rows = (data ?? []).map((r) => ({ ...r, number: references.get(r.id) ?? "—" })) as OrdonnanceRow[];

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
      <ScreenHeader title="Historique des ordonnances" subtitle="Ordonnances déjà prescrites dans cette structure.">
        <Link href="/ordonnances" className="go" style={{ height: 48, padding: "0 20px", borderRadius: 14, fontSize: 14, width: "auto" }}>
          Nouvelle ordonnance
        </Link>
      </ScreenHeader>

      <ModuleTabs
        items={[
          { href: "/ordonnances", label: "Ordonnances" },
          { href: "/ordonnances/historique", label: "Historique des ordonnances" },
        ]}
      />

      <form method="GET" className="card grid grid-cols-1 gap-4 sm:grid-cols-[1.5fr_1fr_1fr_auto]">
        <input
          name="q"
          defaultValue={sp.q ?? ""}
          placeholder="Rechercher un patient"
          className="input"
        />
        <DatePicker name="date" defaultValue={sp.date ?? ""} ariaLabel="Date" />
        <SelectField
          name="status"
          options={[
            { value: "", label: "Tous les statuts" },
            { value: "actif", label: "Valide" },
            { value: "annule", label: "Annulée" },
          ]}
          defaultValue={sp.status ?? ""}
        />
        <button
          type="submit"
          className="btn-primary w-full px-6 sm:w-auto"
          style={{ height: 52, borderRadius: 14 }}
        >
          Filtrer
        </button>
      </form>

      <HistoriqueOrdonnancesClient
        rows={rows}
        structure={structure ?? null}
        logoUrl={logoUrl}
      />
    </div>
  );
}
