-- 0059 : paiements Wave vérifiés par webhook signé et idempotence des événements.
-- Tables internes : aucune lecture/écriture côté navigateur, service_role uniquement.

create table if not exists public.wave_payments (
  id               uuid primary key default gen_random_uuid(),
  structure_id     uuid not null references public.structures (id) on delete cascade,
  client_reference text not null unique check (char_length(client_reference) between 3 and 255),
  plan_id          uuid references public.subscription_plans (id) on delete set null,
  amount           integer not null check (amount > 0),
  session_id       text,
  status           text not null default 'pending'
                   check (status in ('pending', 'succeeded', 'failed', 'expired')),
  created_at       timestamptz not null default now(),
  completed_at     timestamptz
);

create index if not exists wave_payments_structure_idx
  on public.wave_payments (structure_id);

create table if not exists public.wave_payment_events (
  id         text primary key check (char_length(id) between 1 and 100),
  payment_id uuid references public.wave_payments (id) on delete set null,
  type       text not null check (char_length(type) between 1 and 100),
  created_at timestamptz not null default now()
);

alter table public.wave_payments enable row level security;
alter table public.wave_payments force row level security;
alter table public.wave_payment_events enable row level security;
alter table public.wave_payment_events force row level security;

revoke all on public.wave_payments from anon, authenticated;
revoke all on public.wave_payment_events from anon, authenticated;
grant select, insert, update on public.wave_payments to service_role;
grant select, insert, update, delete on public.wave_payment_events to service_role;
