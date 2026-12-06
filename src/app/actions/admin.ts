export async function updateStructurePlan(formData: FormData): Promise<{ success: boolean; message?: string }> {
  const user = await requireRole("platform_admin");

  const id = String(formData.get("structure_id") ?? "");
  const planId = String(formData.get("plan_id") ?? "");
  if (!id || !planId) return { success: false, message: "Structure et formule requis." };

  // Vérifier que la formule existe
  const supabase = createServiceClient();
  const { data: plan } = await supabase.from("subscription_plans").select("id, name, is_unlimited, max_cashiers, max_docteurs").eq("id", planId).maybeSingle();
  if (!plan) return { success: false, message: "Formule introuvable." };

  // Si la formule n'est pas illimitée, vérifier les limites
  if (!plan.is_unlimited) {
    // On pourrait ajouter des vérifications ici si nécessaire
  }

  const { error } = await supabase.from("structures").update({ plan_id: planId }).eq("id", id);
  if (error) return { success: false, message: "Impossible de mettre à jour la structure." };

  await logAudit({
    structureId: id,
    userId: user.id,
    action: "plan_updated",
    details: { structure_id: id, plan_id: planId, plan_name: plan.name },
  });

  return { success: true };
}
