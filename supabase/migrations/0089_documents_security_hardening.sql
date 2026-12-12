-- 0089 : durcissement du module Documents après audit Red Team.
-- Corrige : contrôle du couple document/rôle en base, numérotation non
-- exposée au client, quota de génération, année + unicité des numéros,
-- clés étrangères non bloquantes, journal non modifiable, purge encadrée.

-- 1. Droits explicites (ne pas dépendre des privilèges par défaut).
revoke all on public.document_template_overrides from anon, authenticated;
revoke all on public.document_generations from anon, authenticated;
revoke all on public.document_counters from anon, authenticated;
grant select on public.document_template_overrides to authenticated;
grant select on public.document_generations to authenticated;
-- document_counters : aucune lecture client (RLS sans policy, rights via RPC seulement).

-- 2. Matrice document -> rôles autorisés, côté base.
create table if not exists app.document_access (
  code text not null,
  role text not null,
  primary key (code, role)
);

delete from app.document_access;
insert into app.document_access (code, role)
select code, 'structure_admin' from unnest(array[
  'ADM-01','ADM-02','ADM-03','ADM-04','ADM-05','ADM-06','ADM-07',
  'MED-01','MED-02','MED-03','MED-04','MED-05','MED-06','MED-07','MED-08','MED-09',
  'SOI-01','SOI-02','SOI-03','SOI-04','SOI-05','SOI-06','SOI-07','SOI-08',
  'CERT-01','CERT-02','CERT-03','CERT-04','CERT-05',
  'PAR-01','PAR-02','PAR-03'
]) as code
union all
select code, 'docteur' from unnest(array[
  'ADM-03','ADM-04','ADM-07',
  'MED-01','MED-02','MED-03','MED-04','MED-05','MED-06','MED-07','MED-08','MED-09',
  'SOI-01','SOI-02','SOI-03','SOI-04','SOI-05','SOI-06','SOI-07','SOI-08',
  'CERT-01','CERT-02','CERT-03','CERT-04','CERT-05',
  'PAR-01','PAR-03'
]) as code
union all
select code, 'cashier' from unnest(array[
  'ADM-01','ADM-02','ADM-04','ADM-05','ADM-06','ADM-07',
  'SOI-01','SOI-02','SOI-03','SOI-04',
  'PAR-02'
]) as code;

create or replace function app.document_role_allowed(p_code text, p_role text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from app.document_access
    where code = upper(btrim(coalesce(p_code, '')))
      and role = p_role
  );
$$;
revoke all on function app.document_role_allowed(text, text) from public, anon, authenticated;

-- 3. Numérotation : contrôle du rôle et non exposée directement au client.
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
  if not app.document_role_allowed(v_code, v_role) then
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

-- 4. Journal des générations : année, unicité, immuabilité encadrée.
alter table public.document_generations add column if not exists year integer;
update public.document_generations
   set year = extract(year from created_at)::integer
 where year is null;
alter table public.document_generations alter column year set not null;
alter table public.document_generations drop constraint if exists document_generations_year_check;
alter table public.document_generations add constraint document_generations_year_check
  check (year between 2000 and 2100);
create unique index if not exists document_generations_number_unique
  on public.document_generations (structure_id, code, year, number)
  where number is not null;

-- La suppression d'un compte ne doit plus être bloquée par le journal.
alter table public.document_generations alter column created_by drop not null;
alter table public.document_generations drop constraint if exists document_generations_created_by_fkey;
alter table public.document_generations add constraint document_generations_created_by_fkey
  foreign key (created_by) references public.profiles(id) on delete set null;
alter table public.document_template_overrides drop constraint if exists document_template_overrides_updated_by_fkey;
alter table public.document_template_overrides add constraint document_template_overrides_updated_by_fkey
  foreign key (updated_by) references public.profiles(id) on delete set null;

-- Modification interdite sauf purge RGPD explicitement encadrée.
create or replace function app.block_document_generation_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_setting('app.allow_document_update', true) = 'on' then
    return new;
  end if;
  raise exception 'Modification interdite' using errcode = '42501';
end;
$$;

drop trigger if exists document_generations_no_update on public.document_generations;
create trigger document_generations_no_update before update on public.document_generations
  for each row execute function app.block_document_generation_update();

-- 5. Génération : matrice document/rôle, quota horaire, année.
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
  if not app.document_role_allowed(v_code, v_role) then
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

-- 6. Purge encadrée du contenu médical (rétention RGPD, éditeur uniquement).
create or replace function public.purge_document_payloads(p_keep_days integer default 3650)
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

-- 7. Anonymisation RGPD des documents (appelée par Admin > RGPD).
create or replace function public.anonymize_document_generations(p_structure_id uuid)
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
  if p_structure_id is null then
    raise exception 'Structure requise' using errcode = '22023';
  end if;

  perform set_config('app.allow_document_update', 'on', true);
  update public.document_generations
     set payload = '{}'::jsonb,
         patient_id = null
   where structure_id = p_structure_id
     and (payload <> '{}'::jsonb or patient_id is not null);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.anonymize_document_generations(uuid) from public, anon;
grant execute on function public.anonymize_document_generations(uuid) to authenticated;
