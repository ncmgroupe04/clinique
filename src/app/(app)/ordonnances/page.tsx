import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import ModuleTabs from "@/components/module-tabs";
import ScreenHeader from "../screen-header";
import OrdonnancesClient from "./ordonnances-client";

export default async function OrdonnancesPage() {
  await connection();
  const user = await requireUser();
  if (user.role !== "structure_admin" && user.role !== "docteur") redirect("/tableau");
  if (!user.structureId) redirect("/tableau");

  const supabase = await createClient();
  const { data: structure } = await supabase
    .from("structures")
    .select("*")
    .eq("id", user.structureId)
    .single();

  const { data: altRows } = await supabase
    .from("medication_alternatives")
    .select("medication_id, alternative:medications!medication_alternatives_alternative_id_fkey(dci, dosage, form)");

  const alternatives: Record<string, string[]> = {};
  for (const r of altRows ?? []) {
    const med = r.alternative as unknown as { dci: string; dosage: string | null; form: string } | null;
    if (!med) continue;
    (alternatives[r.medication_id] ??= []).push(`${med.dci}${med.dosage ? " " + med.dosage : ""} · ${med.form}`);
  }

  const logoUrl = structure?.logo_path
    ? `/api/logo?path=${encodeURIComponent(structure.logo_path)}`
    : null;

  return (
    <div className="flex flex-1 flex-col gap-[26px]">
      <ScreenHeader title="Ordonnances" subtitle="Tapez les premières lettres ou dictez un médicament, puis imprimez.">
        <div className="mt-10 hidden items-center gap-3 lg:flex">
          <span className="text-[11px] font-bold uppercase tracking-[1.6px] text-[#8CA1AC]">Aperçu avant impression</span>
          <span className="rounded-full bg-[#DFF3EF] px-2.5 py-1 text-[10px] font-extrabold tracking-[1px] text-[#0B5F54]">A5</span>
        </div>
      </ScreenHeader>
      <ModuleTabs
        items={[
          { href: "/ordonnances", label: "Ordonnances" },
          { href: "/ordonnances/historique", label: "Historique des ordonnances" },
        ]}
      />
      <OrdonnancesClient alternatives={alternatives} structure={structure ?? null} logoUrl={logoUrl} />
    </div>
  );
}