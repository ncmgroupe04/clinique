-- 0071 : Support tickets — restreindre les champs plateforme + invariants inter-structures.

-- Les champs Super Admin ne doivent pas être modifiables directement par
-- `authenticated`, même si une policy UPDATE autorise le propriétaire.
-- Revoquer la table entière puis re-grant uniquement les champs ouvriers ;
-- `REVOKE UPDATE(col)` seul ne retire pas un GRANT UPDATE sur la table.
revoke update on public.support_tickets from authenticated;
grant update (
  status, updated_at, first_response_at, resolved_at, reopened_at
) on public.support_tickets to authenticated;

create or replace function app.support_tickets_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_role text := app.user_role();
  v_is_service boolean := current_user = 'service_role';
begin
  -- Platform admin + services serveur internes ; sinon, restrictions structure.
  if not v_is_service and v_role <> 'platform_admin' then
    if new.assigned_to is distinct from old.assigned_to
       or new.merged_into_id is distinct from old.merged_into_id
       or new.satisfaction is distinct from old.satisfaction
       or new.category is distinct from old.category
       or new.tags is distinct from old.tags
       or new.priority is distinct from old.priority
       or new.sla_due_at is distinct from old.sla_due_at
       or new.escalated_at is distinct from old.escalated_at then
      raise exception 'Champ support réservé à l''administration plateforme' using errcode = '42501';
    end if;
  end if;

  -- `merged_into_id` : jamais soi-même + cible obligatoirement même structure.
  if new.merged_into_id is not null then
    if new.merged_into_id = new.id then
      raise exception 'Fusion invalide' using errcode = '22023';
    end if;
    if not exists (
      select 1
      from public.support_tickets t
      where t.id = new.merged_into_id
        and t.structure_id = new.structure_id
    ) then
      raise exception 'Cible de fusion interdite' using errcode = '42501';
    end if;
  end if;

  -- `assigned_to` : profil valide, actif ; platform_admin ou membre structure.
  if new.assigned_to is not null then
    if not exists (
      select 1
      from public.profiles p
      where p.id = new.assigned_to
        and p.active
        and (p.role = 'platform_admin' or p.structure_id = new.structure_id)
    ) then
      raise exception 'Assigné invalide' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists support_tickets_guard on public.support_tickets;
create trigger support_tickets_guard
before update on public.support_tickets
for each row execute function app.support_tickets_guard();

-- ---------- Paiements Wave plateforme : un seul checkout pending par facture
create unique index if not exists platform_payments_pending_invoice_uniq
  on public.platform_payments (invoice_id)
  where status = 'pending';
