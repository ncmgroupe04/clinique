"use server";

import * as z from "zod";
import { requireRole } from "@/lib/auth";
import { hasPlanFeature } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";

export type ExamLine = {
  label: string;
};

const requestSchema = z.object({
  patientName: z.string().trim().min(1, "Nom requis").max(200),
  patientAge: z.string().trim().max(40),
  lines: z
    .array(z.object({ label: z.string().trim().min(1).max(300) }))
    .min(1, "Au moins un examen")
    .max(100),
});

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

  const parsed = requestSchema.safeParse({ patientName, patientAge, lines });
  if (!parsed.success) throw new Error("Demande d'examen invalide.");
  const { patientName: patient, patientAge: age, lines: cleanLines } = parsed.data;

  const supabase = await createClient();
  const { data: requestId, error } = await supabase.rpc("create_exam_request", {
    p_patient_name: patient,
    p_patient_age: age || null,
    p_items: cleanLines.map((line, i) => ({ label: line.label, sort_order: i + 1 })),
  });
  if (error || !requestId) {
    console.error("create_exam_request", error?.message ?? "no id");
    throw new Error("Création impossible.");
  }

  // Le numéro est attribué atomiquement en base (trigger) : on relit celui de
  // la demande qui vient d'être créée, jamais un comptage côté application.
  const { data: row } = await supabase
    .from("exam_requests")
    .select("reference")
    .eq("id", requestId)
    .maybeSingle();

  return { reference: row?.reference ?? "—" };
}
