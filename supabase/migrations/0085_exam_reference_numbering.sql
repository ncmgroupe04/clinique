-- 0085 : numéro d'examen persistant et atomique (fin des doublons).
--
-- Le numéro n'est plus recalculé à l'affichage : il est attribué en base à
-- l'insertion, par un compteur (structure, jour) mis à jour atomiquement.
-- Deux demandes simultanées ne peuvent donc pas recevoir le même numéro.

alter table public.exam_requests add column if not exists reference text;

create table if not exists public.exam_request_counters (
  structure_id uuid not null references public.structures(id),
  day          date not null,
  last_number  integer not null default 0 check (last_number >= 0),
  primary key (structure_id, day)
);

-- Table interne : aucune policy, aucun grant. Seule la fonction
-- SECURITY DEFINER ci-dessous (propriétaire de la table) y accède.
alter table public.exam_request_counters enable row level security;
alter table public.exam_request_counters force row level security;

-- Numérote les demandes existantes par jour, dans l'ordre de création.
with numbered as (
  select id,
         row_number() over (
           partition by structure_id, (created_at at time zone 'utc')::date
           order by created_at, id
         ) as n,
         (created_at at time zone 'utc') as local_created
  from public.exam_requests
)
update public.exam_requests r
set reference = lpad(numbered.n::text, 3, '0') || '/' || extract(year from numbered.local_created)::int
from numbered
where numbered.id = r.id;

-- Reprend les compteurs au niveau atteint par l'historique existant.
insert into public.exam_request_counters (structure_id, day, last_number)
select structure_id, (created_at at time zone 'utc')::date, count(*)::int
from public.exam_requests
group by structure_id, (created_at at time zone 'utc')::date
on conflict (structure_id, day) do update
  set last_number = greatest(exam_request_counters.last_number, excluded.last_number);

alter table public.exam_requests alter column reference set not null;
create unique index if not exists exam_requests_structure_reference_key
  on public.exam_requests (structure_id, reference);

create or replace function app.assign_exam_reference() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date := (new.created_at at time zone 'utc')::date;
  v_number integer;
begin
  insert into public.exam_request_counters (structure_id, day, last_number)
  values (new.structure_id, v_day, 1)
  on conflict (structure_id, day) do update
    set last_number = public.exam_request_counters.last_number + 1
  returning last_number into v_number;

  new.reference := lpad(v_number::text, 3, '0') || '/' || extract(year from v_day)::int;
  return new;
end;
$$;

drop trigger if exists exam_requests_reference on public.exam_requests;
create trigger exam_requests_reference before insert on public.exam_requests
  for each row execute function app.assign_exam_reference();
