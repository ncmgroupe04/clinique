"use server";

import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type PrescriptionLine = {
  label: string;
  dose: string;
  duration: string;
  quantity: string;
  medicationId?: string | null;
};

/** Création d'ordonnance côté serveur : jamais de RPC ni de lecture de session depuis le navigateur. */
export async function createPrescriptionAction(
  patientName: string,
  patientAge: string,
  lines: PrescriptionLine[],
): Promise<{ reference: string }> {
  const user = await requireRole("structure_admin", "docteur");
  if (!user.structureId) throw new Error("Aucune structure associée.");
  if (!Array.isArray(lines) || lines.length === 0 || lines.length > 100) {
    throw new Error("Ordonnance invalide.");
  }

  const patient = patientName.trim().slice(0, 200);
  const age = patientAge.trim().slice(0, 20);
  if (!patient) throw new Error("Le nom et prénom du patient sont requis.");
  if (!age) throw new Error("L'âge du patient est requis.");

  const supabase = await createClient();
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const { count } = await supabase
    .from("prescriptions")
    .select("id", { count: "exact", head: true })
    .eq("structure_id", user.structureId)
    .gte("created_at", startOfDay.toISOString());
  const reference = `${String((count ?? 0) + 1).padStart(3, "0")}/${new Date().getFullYear()}`;

  const parsePositive = (value: string, max: number) => {
    const n = Number(value);
    if (!Number.isInteger(n) || n <= 0 || n > max) return null;
    return n;
  };

  const { error } = await supabase.rpc("create_prescription", {
    p_patient_name: patient,
    p_patient_age: age,
    p_items: lines.slice(0, 100).map((l, i) => ({
      label: l.label.slice(0, 300),
      posology: l.dose.slice(0, 200),
      duration_days: parsePositive(l.duration, 365),
      quantity: parsePositive(l.quantity, 100),
      medication_id: l.medicationId ?? null,
      sort_order: i + 1,
    })),
  });
  if (error) {
    console.error("create_prescription", error.message);
    throw new Error("Création impossible.");
  }
  return { reference };
}
