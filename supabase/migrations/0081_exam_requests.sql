-- 0081 : module Examens (demande d'examens + lignes).
-- Même modèle que les ordonnances (0024 / 0058) : écriture uniquement via
-- une fonction RPC contrôlée, lecture scopée par structure, pas de suppression.

create table if not exists public.exam_requests (
  id            uuid primary key default gen_random_uuid(),
  structure_id  uuid not null references public.structures(id),
  patient_name  text not null check (char_length(btrim(patient_name)) between 1 and 200),
  patient_age   text check (char_length(patient_age) <= 40),
  doctor_id     uuid not null references public.profiles(id),
  status        text not null default 'actif' check (status in ('actif','annule')),
  cancel_reason text,
  print_count   integer not null default 0 check (print_count >= 0),
  created_at    timestamptz not null default now()
);
create index if not exists exam_requests_structure_created_idx
  on public.exam_requests (structure_id, created_at desc);

create table if not exists public.exam_request_items (
  id              uuid primary key default gen_random_uuid(),
  exam_request_id uuid not null references public.exam_requests(id) on delete cascade,
  label           text not null check (char_length(btrim(label)) between 1 and 300),
  sort_order      integer not null default 0,
  created_at      timestamptz not null default now()
);
create index if not exists exam_request_items_request_idx
  on public.exam_request_items (exam_request_id, sort_order);

-- Pas de suppression physique : on annule (comme les tickets et ordonnances).
drop trigger if exists exam_requests_no_delete on public.exam_requests;
create trigger exam_requests_no_delete before delete on public.exam_requests
  for each row execute function app.block_delete();
drop trigger if exists exam_request_items_no_delete on public.exam_request_items;
create trigger exam_request_items_no_delete before delete on public.exam_request_items
  for each row execute function app.block_delete();

-- RLS
alter table public.exam_requests       enable row level security;
alter table public.exam_requests       force row level security;
alter table public.exam_request_items  enable row level security;
alter table public.exam_request_items  force row level security;

drop policy if exists exam_requests_select on public.exam_requests;
create policy exam_requests_select on public.exam_requests for select to authenticated
  using (structure_id = app.user_structure_id());

drop policy if exists exam_request_items_select on public.exam_request_items;
create policy exam_request_items_select on public.exam_request_items for select to authenticated
  using (
    exists (
      select 1 from public.exam_requests r
      where r.id = exam_request_id and r.structure_id = app.user_structure_id()
    )
  );

grant select on public.exam_requests, public.exam_request_items to authenticated;

-- Création contrôlée : rôle, abonnement, bornes et journal d'audit.
create or replace function public.create_exam_request(
  p_patient_name text,
  p_patient_age text default null,
  p_items jsonb default '[]'::jsonb
) returns uuid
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
  v_request_id uuid;
  v_item jsonb;
  v_label text;
  v_order integer := 0;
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

  if p_patient_name is null or char_length(btrim(p_patient_name)) = 0 then
    raise exception 'Nom du patient requis' using errcode = '22023';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Demande d''examen invalide' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 100 then
    raise exception 'Nombre d''examens invalide' using errcode = '22023';
  end if;

  insert into public.exam_requests (structure_id, patient_name, patient_age, doctor_id)
  values (
    v_structure,
    left(btrim(p_patient_name), 200),
    left(nullif(btrim(coalesce(p_patient_age, '')), ''), 40),
    auth.uid()
  )
  returning id into v_request_id;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_order := v_order + 1;
    v_label := left(btrim(coalesce(v_item->>'label', '')), 300);
    if char_length(v_label) = 0 then
      raise exception 'Examen vide' using errcode = '22023';
    end if;
    insert into public.exam_request_items (exam_request_id, label, sort_order)
    values (v_request_id, v_label, v_order);
  end loop;

  insert into public.audit_log (structure_id, user_id, action, details)
  values (
    v_structure,
    auth.uid(),
    'exam_request_create',
    jsonb_build_object('exam_request_id', v_request_id)
  );

  return v_request_id;
end;
$$;

revoke all on function public.create_exam_request(text, text, jsonb) from public, anon;
grant execute on function public.create_exam_request(text, text, jsonb) to authenticated;
