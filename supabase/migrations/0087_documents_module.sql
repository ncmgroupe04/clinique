-- 0087 : module Documents.
-- Les modÃ¨les standard (catalogue, schÃ©ma des champs, rendu) vivent dans le
-- code. La base ne stocke que :
--   * les personnalisations de mise en page par structure (config impression),
--   * le journal des documents gÃ©nÃ©rÃ©s (audit + archivage Ã©ventuel),
--   * les compteurs de numÃ©rotation sÃ©quentielle.
-- Ã‰criture uniquement via les RPC contrÃ´lÃ©es, lecture scopÃ©e par structure.

-- Personnalisation d'un modÃ¨le depuis le module de configuration d'impression.
create table if not exists public.document_template_overrides (
  structure_id uuid not null references public.structures(id),
  code         text not null check (code ~ '^[A-Z]{3,4}-[0-9]{2}$'),
  layout       jsonb not null default '{}'::jsonb,
  updated_by   uuid references public.profiles(id),
  updated_at   timestamptz not null default now(),
  primary key (structure_id, code),
  check (octet_length(layout::text) <= 20000)
);

-- Journal des documents gÃ©nÃ©rÃ©s (qui, quand, pour quel patient).
create table if not exists public.document_generations (
  id           uuid primary key default gen_random_uuid(),
  structure_id uuid not null references public.structures(id),
  code         text not null check (code ~ '^[A-Z]{3,4}-[0-9]{2}$'),
  number       integer check (number is null or number > 0),
  patient_id   uuid references public.patients(id) on delete set null,
  payload      jsonb not null default '{}'::jsonb,
  created_by   uuid not null references public.profiles(id),
  created_at   timestamptz not null default now(),
  check (octet_length(payload::text) <= 100000)
);
create index if not exists document_generations_structure_created_idx
  on public.document_generations (structure_id, created_at desc);

-- Le journal ne se supprime pas.
drop trigger if exists document_generations_no_delete on public.document_generations;
create trigger document_generations_no_delete before delete on public.document_generations
  for each row execute function app.block_delete();

-- NumÃ©rotation sÃ©quentielle par structure, document et annÃ©e.
create table if not exists public.document_counters (
  structure_id uuid not null references public.structures(id),
  code         text not null check (code ~ '^[A-Z]{3,4}-[0-9]{2}$'),
  year         integer not null check (year between 2000 and 2100),
  last_number  integer not null default 0 check (last_number >= 0),
  primary key (structure_id, code, year)
);

-- RLS : lecture seule, limitÃ©e Ã  la structure du compte.
alter table public.document_template_overrides enable row level security;
alter table public.document_template_overrides force row level security;

drop policy if exists document_template_overrides_select on public.document_template_overrides;
create policy document_template_overrides_select on public.document_template_overrides
  for select to authenticated
  using (structure_id = app.user_structure_id());

grant select on public.document_template_overrides to authenticated;

alter table public.document_generations enable row level security;
alter table public.document_generations force row level security;

drop policy if exists document_generations_select on public.document_generations;
create policy document_generations_select on public.document_generations
  for select to authenticated
  using (structure_id = app.user_structure_id() and app.user_role() = 'structure_admin');

grant select on public.document_generations to authenticated;

alter table public.document_counters enable row level security;
alter table public.document_counters force row level security;

grant select on public.document_counters to authenticated;

-- VÃ©rifie rÃ´le, abonnement actif et structure.
create or replace function app.assert_document_access()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := app.user_role();
  v_structure uuid := app.user_structure_id();
  v_active boolean;
  v_suspended boolean;
  v_ends timestamptz;
begin
  if v_role is null or v_role not in ('structure_admin', 'docteur', 'cashier') or v_structure is null then
    raise exception 'AccÃ¨s refusÃ©' using errcode = '42501';
  end if;
  select active, suspended, subscription_ends_at into v_active, v_suspended, v_ends
    from public.structures where id = v_structure;
  if not coalesce(v_active, false) or coalesce(v_suspended, false)
     or (v_ends is not null and v_ends < now()) then
    raise exception 'Abonnement inactif' using errcode = '42501';
  end if;
  return v_structure;
end;
$$;

revoke all on function app.assert_document_access() from public, anon;

-- NumÃ©ro suivant pour un document (atomique).
create or replace function public.next_document_number(p_code text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_structure uuid := app.assert_document_access();
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_year integer := extract(year from now())::integer;
  v_number integer;
begin
  if v_code !~ '^[A-Z]{3,4}-[0-9]{2}$' then
    raise exception 'Code document invalide' using errcode = '22023';
  end if;

  insert into public.document_counters (structure_id, code, year, last_number)
  values (v_structure, v_code, v_year, 1)
  on conflict (structure_id, code, year)
  do update set last_number = public.document_counters.last_number + 1
  returning last_number into v_number;

  return v_number;
end;
$$;

revoke all on function public.next_document_number(text) from public, anon;
grant execute on function public.next_document_number(text) to authenticated;

-- Enregistrement d'un document gÃ©nÃ©rÃ©.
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
  v_structure uuid := app.assert_document_access();
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
  v_number integer;
  v_id uuid;
  v_created timestamptz;
begin
  if v_code !~ '^[A-Z]{3,4}-[0-9]{2}$' then
    raise exception 'Code document invalide' using errcode = '22023';
  end if;
  if octet_length(v_payload::text) > 100000 then
    raise exception 'Contenu trop volumineux' using errcode = '22023';
  end if;
  if p_patient_id is not null and not exists (
    select 1 from public.patients where id = p_patient_id and structure_id = v_structure
  ) then
    raise exception 'Patient introuvable' using errcode = '22023';
  end if;

  v_number := public.next_document_number(v_code);

  insert into public.document_generations (
    structure_id, code, number, patient_id, payload, created_by
  ) values (
    v_structure, v_code, v_number, p_patient_id, v_payload, auth.uid()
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
