"use server";

import { requireRole } from "@/lib/auth";
import { hasPlanFeature } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";

export type ExamLine = {
  label: string;
};

/** Création d'une demande d'examen côté serveur, via la RPC contrôlée. */
export async function createExamRequestAction(
  patientName: string,
  patientAge: string,
  lines: ExamLine[],
): Promise<{ reference: string }> {
  const user = await requireRole("structure_admin", "docteur");
  if (!user.structureId) throw new Error("Aucune structure associée.");
  if (!(await hasPlanFeature(user.structureId, "examens"))) {
    throw new Error("Le module Examens n'est pas inclus dans votre formule.");
  }
  if (!Array.isArray(lines) || lines.length === 0 || lines.length > 100) {
    throw new Error("Demande d'examen invalide.");
  }

  const patient = patientName.trim().slice(0, 200);
  const age = patientAge.trim().slice(0, 40);
  if (!patient) throw new Error("Le nom et prénom du patient sont requis.");

  const cleanLines = lines
    .map((line) => ({ label: String(line.label ?? "").trim().slice(0, 300) }))
    .filter((line) => line.label.length > 0);
  if (cleanLines.length === 0) throw new Error("Ajoutez au moins un examen.");

  const supabase = await createClient();
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const { count } = await supabase
    .from("exam_requests")
    .select("id", { count: "exact", head: true })
    .eq("structure_id", user.structureId)
    .gte("created_at", startOfDay.toISOString());
  const reference = `${String((count ?? 0) + 1).padStart(3, "0")}/${new Date().getFullYear()}`;

  const { error } = await supabase.rpc("create_exam_request", {
    p_patient_name: patient,
    p_patient_age: age || null,
    p_items: cleanLines.map((line, i) => ({ label: line.label, sort_order: i + 1 })),
  });
  if (error) {
    console.error("create_exam_request", error.message);
    throw new Error("Création impossible.");
  }
  return { reference };
}
