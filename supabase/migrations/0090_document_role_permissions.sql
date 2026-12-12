-- 0090 : droits par rôle configurables par le propriétaire de la structure,
-- et rétention de 90 jours du contenu des documents générés.
--
-- La matrice par défaut reste app.document_access (0089). Le propriétaire
-- peut accorder ou révoquer, document par document, l'accès des rôles
-- 'docteur' et 'cashier' ; 'structure_admin' conserve toujours l'accès.

create table if not exists public.document_role_permissions (
  structure_id uuid not null references public.structures(id),
  code         text not null check (code ~ '^[A-Z]{3,4}-[0-9]{2}$'),
  role         text not null check (role in ('docteur', 'cashier')),
  allowed      boolean not null,
  updated_by   uuid references public.profiles(id) on delete set null,
  updated_at   timestamptz not null default now(),
  primary key (structure_id, code, role)
);

alter table public.document_role_permissions enable row level security;
alter table public.document_role_permissions force row level security;
revoke all on public.document_role_permissions from anon, authenticated;

drop policy if exists document_role_permissions_select on public.document_role_permissions;
create policy document_role_permissions_select on public.document_role_permissions
  for select to authenticated
  using (structure_id = app.user_structure_id());

grant select on public.document_role_permissions to authenticated;

-- Rôle effectif : personnalisation de la structure si elle existe, sinon défaut.
create or replace function app.document_role_allowed(p_structure_id uuid, p_code text, p_role text)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_allowed boolean;
begin
  if not exists (select 1 from app.document_access where code = v_code and role = 'structure_admin') then
    return false;
  end if;
  if p_role = 'structure_admin' then
    return true;
  end if;
  select allowed into v_allowed
    from public.document_role_permissions
   where structure_id = p_structure_id and code = v_code and role = p_role;
  if found then
    return v_allowed;
  end if;
  return exists (select 1 from app.document_access where code = v_code and role = p_role);
end;
$$;
revoke all on function app.document_role_allowed(uuid, text, text) from public, anon, authenticated;

-- Numérotation : même contrôle, avec la structure du compte.
create or replace function public.next_document_number(p_code text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := app.user_role();
  v_structure uuid := app.assert_document_access();
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_year integer := extract(year from now())::integer;
  v_number integer;
begin
  if not app.document_role_allowed(v_structure, v_code, v_role) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;

  insert into public.document_counters (structure_id, code, year, last_number)
  values (v_structure, v_code, v_year, 1)
  on conflict (structure_id, code, year)
  do update set last_number = public.document_counters.last_number + 1
  returning last_number into v_number;

  return v_number;
end;
$$;
revoke all on function public.next_document_number(text) from public, anon, authenticated;

-- Génération : droits effectifs + purge automatique au-delà de 90 jours.
create or replace function public.create_document_generation(
  p_code       text,
  p_patient_id uuid default null,
  p_payload    jsonb default '{}'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := app.user_role();
  v_structure uuid := app.assert_document_access();
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
  v_year integer := extract(year from now())::integer;
  v_recent integer;
  v_number integer;
  v_id uuid;
  v_created timestamptz;
begin
  if not app.document_role_allowed(v_structure, v_code, v_role) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if octet_length(v_payload::text) > 100000 then
    raise exception 'Contenu trop volumineux' using errcode = '22023';
  end if;
  if p_patient_id is not null and not exists (
    select 1 from public.patients where id = p_patient_id and structure_id = v_structure
  ) then
    raise exception 'Patient introuvable' using errcode = '22023';
  end if;

  select count(*) into v_recent
    from public.document_generations
   where structure_id = v_structure
     and created_by = auth.uid()
     and created_at > now() - interval '1 hour';
  if v_recent >= 60 then
    raise exception 'Trop de documents générés récemment, réessayez plus tard' using errcode = '22023';
  end if;

  -- Rétention : le contenu médical au-delà de 90 jours est effacé.
  perform set_config('app.allow_document_update', 'on', true);
  update public.document_generations
     set payload = '{}'::jsonb,
         patient_id = null
   where structure_id = v_structure
     and created_at < now() - interval '90 days'
     and (payload <> '{}'::jsonb or patient_id is not null);
  perform set_config('app.allow_document_update', '', true);

  v_number := public.next_document_number(v_code);

  insert into public.document_generations (
    structure_id, code, year, number, patient_id, payload, created_by
  ) values (
    v_structure, v_code, v_year, v_number, p_patient_id, v_payload, auth.uid()
  )
  returning id, created_at into v_id, v_created;

  insert into public.audit_log (structure_id, user_id, action, details)
  values (
    v_structure,
    auth.uid(),
    'document_generated',
    jsonb_build_object('document_generation_id', v_id, 'code', v_code, 'number', v_number)
  );

  return jsonb_build_object('id', v_id, 'number', v_number, 'created_at', v_created);
end;
$$;
revoke all on function public.create_document_generation(text, uuid, jsonb) from public, anon;
grant execute on function public.create_document_generation(text, uuid, jsonb) to authenticated;

-- Purge manuelle : rétention par défaut de 90 jours.
create or replace function public.purge_document_payloads(p_keep_days integer default 90)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if app.user_role() is distinct from 'platform_admin' then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if p_keep_days is null or p_keep_days < 1 or p_keep_days > 36500 then
    raise exception 'Durée invalide' using errcode = '22023';
  end if;

  perform set_config('app.allow_document_update', 'on', true);
  update public.document_generations
     set payload = '{}'::jsonb,
         patient_id = null
   where created_at < now() - make_interval(days => p_keep_days)
     and (payload <> '{}'::jsonb or patient_id is not null);
  get diagnostics v_count = row_count;

  insert into public.audit_log (structure_id, user_id, action, details)
  values (null, auth.uid(), 'document_payloads_purged',
          jsonb_build_object('rows', v_count, 'keep_days', p_keep_days));
  return v_count;
end;
$$;
revoke all on function public.purge_document_payloads(integer) from public, anon;
grant execute on function public.purge_document_payloads(integer) to authenticated;

-- L'ancienne signature à deux arguments n'est plus utilisée.
drop function if exists app.document_role_allowed(text, text);
