"use server";

import type { CarnetFields } from "@/lib/carnet";
import { requireRole } from "@/lib/auth";
import { hasPlanFeature } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";

export type SavedCarnet = {
  id: string;
  createdAt: string;
};

/**
 * Enregistre une version du carnet dans le dossier du patient.
 * Le patient peut perdre son papier : le médecin retrouve ici les
 * informations et peut réimprimer la dernière version.
 */
export async function saveCarnetAction(
  patientName: string,
  fields: CarnetFields,
): Promise<SavedCarnet> {
  const user = await requireRole("structure_admin", "docteur");
  if (!user.structureId) throw new Error("Aucune structure associée.");
  if (!(await hasPlanFeature(user.structureId, "carnet"))) {
    throw new Error("Le carnet patient n'est pas inclus dans votre formule.");
  }

  const patient = patientName.trim().slice(0, 200);
  if (!patient) throw new Error("Patient introuvable.");

  const text = (value: string | null | undefined, max: number) =>
    String(value ?? "").trim().slice(0, max);

  const birthYear = /^\d{4}$/.test(fields.birthYear.trim()) ? fields.birthYear.trim() : null;
  const relation = ["pere", "mere", "autre"].includes(fields.relation) ? fields.relation : "";
  const firstVisit = /^\d{4}-\d{2}-\d{2}$/.test(fields.firstVisit) ? fields.firstVisit : null;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_patient_carnet", {
    p_patient_name: patient,
    p_prenoms: text(fields.prenoms, 120),
    p_nom: text(fields.nom, 120),
    p_birth_year: birthYear,
    p_guardian: text(fields.guardian, 120),
    p_relation: relation,
    p_address: text(fields.address, 160),
    p_first_visit: firstVisit,
  });

  if (error) {
    console.error("create_patient_carnet", error.message);
    throw new Error("Enregistrement du carnet impossible.");
  }

  const saved = data as { id?: string; created_at?: string } | null;
  if (!saved?.id) throw new Error("Enregistrement du carnet impossible.");

  return {
    id: saved.id,
    createdAt: saved.created_at ?? new Date().toISOString(),
  };
}
