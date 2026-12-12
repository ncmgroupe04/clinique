"use server";

import { revalidatePath } from "next/cache";
import { requireRole, requireUser } from "@/lib/auth";
import { assertPlanFeature } from "@/lib/plans";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { logAudit } from "@/lib/audit";
import { allowedValueKeys, getDocumentDefinition, optionalBlockIndexes } from "@/lib/documents/catalog";
import {
  documentCodeSchema,
  documentLayoutSchema,
  documentPermissionsSchema,
  recordDocumentGenerationSchema,
  type DocumentActionState,
} from "@/lib/validations/documents";

function revalidateDocuments() {
  revalidatePath("/documents");
  revalidatePath("/impression");
  revalidatePath("/impression/documents");
}

export async function saveDocumentLayout(code: string, layout: unknown): Promise<DocumentActionState> {
  const user = await requireRole("structure_admin", "platform_admin");
  if (!user.structureId) return { message: "Aucune structure associée." };
  try {
    await assertPlanFeature(user.structureId, "documents");
  } catch (error) {
    return { message: error instanceof Error ? error.message : "Formule insuffisante." };
  }

  const parsedCode = documentCodeSchema.safeParse(String(code ?? "").trim().toUpperCase());
  const parsedLayout = documentLayoutSchema.safeParse(layout);
  if (!parsedCode.success || !parsedLayout.success) return { message: "Réglage invalide." };
  const definition = getDocumentDefinition(parsedCode.data);
  if (!definition) return { message: "Document inconnu." };
  const optional = optionalBlockIndexes(definition);
  if (parsedLayout.data.hiddenBlocks.some((index) => !optional.has(index))) {
    return { message: "Réglage invalide." };
  }

  const supabase = createServiceClient();
  const { error } = await supabase.from("document_template_overrides").upsert({
    structure_id: user.structureId,
    code: parsedCode.data,
    layout: parsedLayout.data,
    updated_by: user.id,
    updated_at: new Date().toISOString(),
  });
  if (error) return { message: "Enregistrement impossible." };

  await logAudit({
    structureId: user.structureId,
    userId: user.id,
    action: "document_layout_updated",
    details: { code: parsedCode.data },
  });
  revalidateDocuments();
  return { success: true, message: "Mise en page enregistrée." };
}

export async function resetDocumentLayout(code: string): Promise<DocumentActionState> {
  const user = await requireRole("structure_admin", "platform_admin");
  if (!user.structureId) return { message: "Aucune structure associée." };
  try {
    await assertPlanFeature(user.structureId, "documents");
  } catch (error) {
    return { message: error instanceof Error ? error.message : "Formule insuffisante." };
  }

  const parsedCode = documentCodeSchema.safeParse(String(code ?? "").trim().toUpperCase());
  if (!parsedCode.success) return { message: "Code invalide." };

  const supabase = createServiceClient();
  const { error } = await supabase
    .from("document_template_overrides")
    .delete()
    .eq("structure_id", user.structureId)
    .eq("code", parsedCode.data);
  if (error) return { message: "Réinitialisation impossible." };

  await logAudit({
    structureId: user.structureId,
    userId: user.id,
    action: "document_layout_reset",
    details: { code: parsedCode.data },
  });
  revalidateDocuments();
  return { success: true, message: "Modèle réinitialisé au standard." };
}

export async function recordDocumentGeneration(input: unknown): Promise<DocumentActionState> {
  const user = await requireUser();
  if (!user.structureId) return { message: "Aucune structure associée." };
  try {
    await assertPlanFeature(user.structureId, "documents");
  } catch (error) {
    return { message: error instanceof Error ? error.message : "Formule insuffisante." };
  }

  const parsed = recordDocumentGenerationSchema.safeParse(input);
  if (!parsed.success) return { message: "Document invalide." };

  const definition = getDocumentDefinition(parsed.data.code);
  if (!definition) {
    return { message: "Accès refusé." };
  }
  const allowed = allowedValueKeys(definition);
  if (Object.keys(parsed.data.payload).some((key) => !allowed.has(key))) {
    return { message: "Document invalide." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_document_generation", {
    p_code: parsed.data.code,
    p_patient_id: parsed.data.patientId ?? null,
    p_payload: parsed.data.payload,
  });
  if (error) {
    if (error.code === "PGRST202" || error.code === "42883") {
      return { message: "Enregistrement impossible. Réessayez ou contactez le support." };
    }
    if (error.code === "42501") {
      return { message: "Accès refusé ou abonnement inactif." };
    }
    return { message: "Enregistrement impossible." };
  }

  const result = (data ?? {}) as { number?: number };
  return { success: true, number: result.number };
}

export async function saveDocumentPermissions(entries: unknown): Promise<DocumentActionState> {
  const user = await requireRole("structure_admin");
  if (!user.structureId) return { message: "Aucune structure associée." };
  try {
    await assertPlanFeature(user.structureId, "documents");
  } catch (error) {
    return { message: error instanceof Error ? error.message : "Formule insuffisante." };
  }

  const parsed = documentPermissionsSchema.safeParse(entries);
  if (!parsed.success) return { message: "Réglage invalide." };
  for (const entry of parsed.data) {
    if (!getDocumentDefinition(entry.code)) return { message: "Document inconnu." };
  }

  const supabase = createServiceClient();
  const { error } = await supabase.from("document_role_permissions").upsert(
    parsed.data.map((entry) => ({
      structure_id: user.structureId,
      code: entry.code,
      role: entry.role,
      allowed: entry.allowed,
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    })),
  );
  if (error) return { message: "Enregistrement impossible." };

  await logAudit({
    structureId: user.structureId,
    userId: user.id,
    action: "document_permissions_updated",
    details: { entries: parsed.data.length },
  });
  revalidateDocuments();
  return { success: true, message: "Droits d'accès enregistrés." };
}
