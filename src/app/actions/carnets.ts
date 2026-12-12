"use server";

import * as z from "zod";
import type { CarnetFields } from "@/lib/carnet";
import { requireRole } from "@/lib/auth";
import { hasPlanFeature } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";

export type SavedCarnet = {
  id: string;
  createdAt: string;
};

const fieldsSchema = z.object({
  prenoms: z.string().trim().max(120),
  nom: z.string().trim().max(120),
  birthYear: z.string().trim().max(4),
  guardian: z.string().trim().max(120),
  relation: z.enum(["", "pere", "mere", "autre"]),
  address: z.string().trim().max(160),
  firstVisit: z.string().trim().max(10),
});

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
    throw new Error(
      "Le carnet patient n'est pas disponible avec votre formule actuelle. Passez à une formule supérieure (Standard ou Pro) pour l'utiliser.",
    );
  }

  const patient = z.string().trim().min(1).max(200).safeParse(patientName);
  if (!patient.success) throw new Error("Patient introuvable.");

  const parsed = fieldsSchema.safeParse(fields);
  if (!parsed.success) throw new Error("Informations du carnet invalides.");
  const data = parsed.data;

  if (data.birthYear) {
    if (!/^\d{4}$/.test(data.birthYear)) throw new Error("Année de naissance invalide (4 chiffres).");
    const year = Number(data.birthYear);
    const max = new Date().getFullYear() + 1;
    if (year < 1900 || year > max) throw new Error(`Année de naissance hors limites (1900–${max}).`);
  }
  if (data.firstVisit && !/^\d{4}-\d{2}-\d{2}$/.test(data.firstVisit)) {
    throw new Error("Date de première consultation invalide.");
  }

  const supabase = await createClient();
  const { data: saved, error } = await supabase.rpc("create_patient_carnet", {
    p_patient_name: patient.data,
    p_prenoms: data.prenoms,
    p_nom: data.nom,
    p_birth_year: data.birthYear || null,
    p_guardian: data.guardian,
    p_relation: data.relation,
    p_address: data.address,
    p_first_visit: data.firstVisit || null,
  });

  if (error) {
    console.error("create_patient_carnet", error.message);
    throw new Error("Enregistrement du carnet impossible.");
  }

  const row = saved as { id?: string; created_at?: string } | null;
  if (!row?.id) throw new Error("Enregistrement du carnet impossible.");

  return {
    id: row.id,
    createdAt: row.created_at ?? new Date().toISOString(),
  };
}
