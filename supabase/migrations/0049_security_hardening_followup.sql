-- 0049 : corrections suite à l'audit de sécurité du 27/11/2026.
--  1. suppression de la surcharge non sécurisée de create_invoice (prix client,
--     aucun contrôle d'abonnement ni de quota) ;
--  2. suspension / expiration appliquées dans les helpers RLS (échec fermé) ;
--  3. colonne audit_log.prescription_id manquante ;
--  4. quota lié à la structure de l'appelant ;
--  5. bucket des logos repassé en privé + logo_path non modifiable par le client ;
--  6. lecture des ordonnances réservée aux soignants ;
--  7. protection des soins déjà facturés contre la suppression directe.

-- 1. Une seule version de create_invoice : la version durcie à 5 arguments (0045).
--    Les appels à 4 arguments résolvent désormais vers elle (p_template_id par défaut).
drop function if exists public.create_invoice(text, jsonb, integer, integer);

-- 2. Le contexte applicateur tient compte de la suspension et de l'expiration.
--    Un platform_admin n'a pas de structure : il reste autorisé.
create or replace function app.user_role() returns text
language sql stable security definer set search_path = ''
as $$
  select p.role
  from public.profiles p
  left join public.structures s on s.id = p.structure_id
  where p.id = auth.uid()
    and p.active
    and (
      p.role = 'platform_admin'
      or (
        s.active
        and not coalesce(s.suspended, false)
        and (s.subscription_ends_at is null or s.subscription_ends_at >= now())
      )
    )
$$;

create or replace function app.user_structure_id() returns uuid
language sql stable security definer set search_path = ''
as $$
  select p.structure_id
  from public.profiles p
  join public.structures s on s.id = p.structure_id
  where p.id = auth.uid()
    and p.active
    and s.active
    and not coalesce(s.suspended, false)
    and (s.subscription_ends_at is null or s.subscription_ends_at >= now())
$$;

-- 3. La création d'ordonnance (0047) inscrivait dans une colonne inexistante.
alter table public.audit_log add column if not exists prescription_id uuid;

-- 4. Le quota ne peut pas être consommé pour le compte d'une autre structure.
create or replace function app.assert_document_quota(p_structure_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_plan_id uuid;
  v_max integer;
  v_month date := date_trunc('month', now())::date;
  v_used integer;
begin
  if p_structure_id is null or p_structure_id is distinct from app.user_structure_id() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;

  select plan_id into v_plan_id from public.structures where id = p_structure_id;
  if v_plan_id is null then
    return; -- période d'essai / formule ami
  end if;
  select max_documents_per_month into v_max
    from public.subscription_plans where id = v_plan_id;
  if v_max is null then
    return; -- illimité
  end if;

  insert into public.document_quota_counters (structure_id, month, used)
  values (p_structure_id, v_month, 0)
  on conflict (structure_id, month) do nothing;

  select used into v_used
    from public.document_quota_counters
   where structure_id = p_structure_id and month = v_month
   for update;

  if v_used >= v_max then
    raise exception 'Quota mensuel atteint (% documents).', v_max using errcode = 'P0001';
  end if;

  update public.document_quota_counters
     set used = used + 1
   where structure_id = p_structure_id and month = v_month;
end;
$$;
revoke all on function app.assert_document_quota(uuid) from public, anon;
grant execute on function app.assert_document_quota(uuid) to authenticated;

-- 5. Logos : les policies de lecture redeviennent effectives, et le chemin ne
--    peut plus être écrit directement via PostgREST (contrôle de signature dans /api/logo).
update storage.buckets set public = false where id = 'structure-logos';
revoke update (logo_path) on public.structures from authenticated;
alter table public.structures drop constraint if exists structures_logo_path_check;
alter table public.structures add constraint structures_logo_path_check
  check (logo_path is null or logo_path ~ '^[0-9a-fA-F-]{36}/logo\.(png|jpg|webp)$');

-- 6. Secret médical : un caissier ne lit pas les ordonnances.
drop policy if exists prescriptions_select on public.prescriptions;
create policy prescriptions_select on public.prescriptions for select to authenticated
  using (
    structure_id = app.user_structure_id()
    and app.user_role() in ('structure_admin', 'docteur')
  );
drop policy if exists prescription_items_select on public.prescription_items;
create policy prescription_items_select on public.prescription_items for select to authenticated
  using (
    app.user_role() in ('structure_admin', 'docteur')
    and exists (
      select 1 from public.prescriptions p
       where p.id = prescription_id and p.structure_id = app.user_structure_id()
    )
  );

-- 7. Un soin déjà utilisé dans une facture ne peut pas être supprimé,
--    même par un appel REST direct qui contourne l'action serveur.
create or replace function app.block_used_care_delete() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (
    select 1 from public.invoice_items i
      join public.invoices f on f.id = i.invoice_id
     where f.structure_id = old.structure_id
       and i.care_name = old.name
  ) then
    raise exception 'Soin déjà utilisé dans une facture : suppression refusée.' using errcode = '23514';
  end if;
  return old;
end;
$$;
drop trigger if exists cares_block_used_delete on public.cares;
create trigger cares_block_used_delete before delete on public.cares
  for each row execute function app.block_used_care_delete();
