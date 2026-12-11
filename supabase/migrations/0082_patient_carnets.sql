-- 0082 : carnets patients versionnés.
-- Le carnet est remis au patient sur papier, mais chaque version reste au
-- dossier : si le patient perd son document, le médecin retrouve les
-- informations et peut réimprimer. Écriture uniquement via la RPC contrôlée,
-- lecture scopée par structure, pas de suppression (historique).

create table if not exists public.patient_carnets (
  id           uuid primary key default gen_random_uuid(),
  structure_id uuid not null references public.structures(id),
  patient_name text not null check (char_length(btrim(patient_name)) between 1 and 200),
  prenoms      text not null default '' check (char_length(prenoms) <= 120),
  nom          text not null default '' check (char_length(nom) <= 120),
  birth_year   text check (birth_year is null or birth_year ~ '^[0-9]{4}$'),
  guardian     text not null default '' check (char_length(guardian) <= 120),
  relation     text not null default '' check (relation in ('', 'pere', 'mere', 'autre')),
  address      text not null default '' check (char_length(address) <= 160),
  first_visit  date,
  created_by   uuid not null references public.profiles(id),
  created_at   timestamptz not null default now()
);
create index if not exists patient_carnets_structure_created_idx
  on public.patient_carnets (structure_id, created_at desc);
create index if not exists patient_carnets_structure_patient_idx
  on public.patient_carnets (structure_id, lower(btrim(patient_name)), created_at desc);

-- L'historique ne se supprime pas.
drop trigger if exists patient_carnets_no_delete on public.patient_carnets;
create trigger patient_carnets_no_delete before delete on public.patient_carnets
  for each row execute function app.block_delete();

-- RLS : lecture seule, limitée à la structure du compte.
alter table public.patient_carnets enable row level security;
alter table public.patient_carnets force row level security;

drop policy if exists patient_carnets_select on public.patient_carnets;
create policy patient_carnets_select on public.patient_carnets for select to authenticated
  using (structure_id = app.user_structure_id());

grant select on public.patient_carnets to authenticated;

-- Enregistrement contrôlé d'une nouvelle version : rôle, abonnement, bornes,
-- format des champs et journal d'audit.
create or replace function public.create_patient_carnet(
  p_patient_name text,
  p_prenoms      text default null,
  p_nom          text default null,
  p_birth_year   text default null,
  p_guardian     text default null,
  p_relation     text default null,
  p_address      text default null,
  p_first_visit  date default null
) returns jsonb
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
  v_patient text;
  v_birth text;
  v_relation text;
  v_id uuid;
  v_created timestamptz;
begin
  if v_role is null or v_role not in ('structure_admin', 'docteur') or v_structure is null then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;

  select active, suspended, subscription_ends_at into v_active, v_suspended, v_ends
    from public.structures where id = v_structure;
  if not coalesce(v_active, false) or coalesce(v_suspended, false)
     or (v_ends is not null and v_ends < now()) then
    raise exception 'Abonnement inactif' using errcode = '42501';
  end if;

  v_patient := left(btrim(coalesce(p_patient_name, '')), 200);
  if char_length(v_patient) = 0 then
    raise exception 'Nom du patient requis' using errcode = '22023';
  end if;

  v_birth := nullif(btrim(coalesce(p_birth_year, '')), '');
  if v_birth is not null then
    if v_birth !~ '^[0-9]{4}$'
       or v_birth::integer < 1900
       or v_birth::integer > extract(year from now())::integer + 1 then
      raise exception 'Année de naissance invalide' using errcode = '22023';
    end if;
  end if;

  v_relation := coalesce(nullif(btrim(coalesce(p_relation, '')), ''), '');
  if v_relation not in ('', 'pere', 'mere', 'autre') then
    raise exception 'Lien de parenté invalide' using errcode = '22023';
  end if;

  insert into public.patient_carnets (
    structure_id, patient_name, prenoms, nom, birth_year,
    guardian, relation, address, first_visit, created_by
  ) values (
    v_structure,
    v_patient,
    left(btrim(coalesce(p_prenoms, '')), 120),
    left(btrim(coalesce(p_nom, '')), 120),
    v_birth,
    left(btrim(coalesce(p_guardian, '')), 120),
    v_relation,
    left(btrim(coalesce(p_address, '')), 160),
    p_first_visit,
    auth.uid()
  )
  returning id, created_at into v_id, v_created;

  insert into public.audit_log (structure_id, user_id, action, details)
  values (
    v_structure,
    auth.uid(),
    'patient_carnet_save',
    jsonb_build_object('patient_carnet_id', v_id)
  );

  return jsonb_build_object('id', v_id, 'created_at', v_created);
end;
$$;

revoke all on function public.create_patient_carnet(text, text, text, text, text, text, text, date) from public, anon;
grant execute on function public.create_patient_carnet(text, text, text, text, text, text, text, date) to authenticated;
