-- 0068 : privilèges Support enrichi (notes internes, pièces jointes par liens, métadonnées).

grant insert (kind, attachments) on public.support_messages to authenticated;

grant update (
  status, assigned_to, category, tags, priority, sla_due_at, escalated_at,
  merged_into_id, satisfaction, reopened_at, first_response_at, resolved_at, updated_at
) on public.support_tickets to authenticated;
