import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getNextReceipt } from "@/lib/receipts";
import ScreenHeader from "../screen-header";
import ReglagesForm from "./reglages-form";
import CashierTarifsToggles from "./cashier-tarifs-toggles";
import CashierClinicalAccessToggle from "./cashier-clinical-access-toggle";
import ResetTestData from "./reset-test-data";
import { updateCashierTarifsAccess } from "@/app/actions/cashier-tarifs";
import { updateCashierClinicalAccess } from "@/app/actions/cashier-clinical-access";
import { APP_VERSION } from "@/lib/version";

export default async function ReglagesPage() {
  await connection();
  const user = await requireUser();
  if (user.role !== "structure_admin" && user.role !== "platform_admin") {
    redirect("/tableau");
  }
  if (!user.structureId) redirect("/tableau");

  const supabase = await createClient();
  const { data: structure } = await supabase
    .from("structures")
    .select("*")
    .eq("id", user.structureId)
    .single();

  if (!structure) redirect("/tableau");

  const nextReceipt = await getNextReceipt(supabase, user.structureId);
  const dateLabel = new Date().toLocaleDateString("fr-FR");
  const lockedAt = structure.test_data_locked_at
    ? new Date(structure.test_data_locked_at as string).toLocaleDateString("fr-FR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      })
    : null;

  const [{ count: ticketCount }, { count: invoiceCount }] = await Promise.all([
    supabase
      .from("tickets")
      .select("id", { count: "exact", head: true })
      .eq("structure_id", user.structureId),
    supabase
      .from("invoices")
      .select("id", { count: "exact", head: true })
      .eq("structure_id", user.structureId),
  ]);

  return (
    <div className="flex flex-1 flex-col gap-[26px]">
      <ScreenHeader
        title="Réglages · En-tête"
        subtitle="À configurer en premier : l’en-tête s’imprime sur chaque ordonnance et chaque ticket."
      >
        <span className="rounded-full bg-[#DFF3EF] px-3 py-2 text-[11px] font-extrabold tracking-[1px] text-[#0B5F54]">
          Version {APP_VERSION}
        </span>
        <Link
          href="/aide-impression"
          className="inline-flex items-center gap-2 rounded-[14px] border border-border bg-white px-4 py-2.5 text-sm font-semibold text-accent"
        >
          Aide à l&apos;impression
        </Link>
      </ScreenHeader>
      <ReglagesForm
        defaults={{
          name: structure.name ?? "",
          address: structure.address ?? "",
          phone: structure.phone ?? "",
          header_text: structure.header_text ?? "",
          paper_width_mm: structure.paper_width_mm ?? 80,
          logo_path: structure.logo_path ?? "",
          structureId: user.structureId,
        }}
        nextReceipt={nextReceipt}
        dateLabel={dateLabel}
      />
      <CashierTarifsToggles
        action={updateCashierTarifsAccess}
        tarifsSoins={structure.cashier_can_manage_tarifs_soins === true}
        tarifsTickets={structure.cashier_can_manage_tarifs_tickets === true}
      />
      <CashierClinicalAccessToggle
        action={updateCashierClinicalAccess}
        enabled={structure.cashier_clinical_access === true}
      />
      {user.role === "structure_admin" && (
        <ResetTestData
          ticketCount={ticketCount ?? 0}
          invoiceCount={invoiceCount ?? 0}
          lockedAt={lockedAt}
        />
      )}
    </div>
  );
}
