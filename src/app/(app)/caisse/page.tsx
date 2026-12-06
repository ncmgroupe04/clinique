import { redirect } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getCaisseData } from "@/lib/caisse";
import ScreenHeader from "../screen-header";
import CaisseClient from "./caisse-client";

export default async function CaissePage() {
  await connection();
  const user = await requireUser();
  if (user.role !== "structure_admin" && user.role !== "cashier") {
    redirect("/tableau");
  }
  if (!user.structureId) redirect("/tableau");

  const supabase = await createClient();
  const cashierId = user.role === "cashier" ? user.id : null;
  const initial = await getCaisseData(supabase, user.structureId, "today", null, null, cashierId);

  return (
    <div className="flex flex-1 flex-col gap-[26px]">
      <ScreenHeader
        title="Caisse"
        subtitle={
          user.role === "cashier"
            ? "Vos encaissements, vos dépenses et votre solde."
            : "Encaissements, dépenses et solde de la structure."
        }
      >
        {user.role === "structure_admin" && (
          <Link
            href="/rapports/caissiers"
            className="btn-secondary"
            style={{ height: 40, padding: "0 14px", borderRadius: 12, fontSize: 13, width: "auto" }}
          >
            Caisse par caissier
          </Link>
        )}
      </ScreenHeader>
      <CaisseClient initial={initial} viewerId={user.id} role={user.role} />
    </div>
  );
}
