-- 0066 : extensions Super Admin (additives, sans réécriture destructive).

-- ---------- Structures : contact, notes, pilotage, facturation
alter table public.structures
  add column if not exists contact_email text,
  add column if not exists internal_notes text check (internal_notes is null or char_length(internal_notes) <= 5000),
  add column if not exists last_activity_at timestamptz,
  add column if not exists trial_ends_at timestamptz,
  add column if not exists billing_name text check (billing_name is null or char_length(billing_name) <= 200),
  add column if not exists billing_address text check (billing_address is null or char_length(billing_address) <= 500),
  add column if not exists discount_percent integer check (discount_percent is null or discount_percent between 0 and 100),
  add column if not exists deleted_at timestamptz;

create index if not exists structures_last_activity_idx on public.structures (last_activity_at desc);

-- ---------- Forfaits : essai, remises annuelles, historique
alter table public.subscription_plans
  add column if not exists registration_fee integer not null default 0 check (registration_fee >= 0),
  add column if not exists trial_days integer not null default 0 check (trial_days >= 0),
  add column if not exists annual_discount_percent integer not null default 0 check (annual_discount_percent between 0 and 100);

create table if not exists public.plan_price_history (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.subscription_plans (id) on delete cascade,
  monthly_price integer not null check (monthly_price >= 0),
  registration_fee integer not null check (registration_fee >= 0),
  recorded_at timestamptz not null default now(),
  recorded_by uuid,
  reason text check (reason is null or char_length(reason) <= 300)
);
create index if not exists plan_price_history_plan_idx on public.plan_price_history (plan_id, recorded_at desc);

alter table public.plan_price_history enable row level security;
alter table public.plan_price_history force row level security;
revoke all on public.plan_price_history from public, anon;
grant select on public.plan_price_history to authenticated;
drop policy if exists plan_price_history_select on public.plan_price_history;
create policy plan_price_history_select on public.plan_price_history for select to authenticated
  using (app.user_role() = 'platform_admin');

create table if not exists public.platform_addons (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  description text check (description is null or char_length(description) <= 500),
  monthly_price integer not null check (monthly_price >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.platform_addons enable row level security;
alter table public.platform_addons force row level security;
revoke all on public.platform_addons from public, anon;
grant select on public.platform_addons to authenticated;
drop policy if exists platform_addons_select on public.platform_addons;
create policy platform_addons_select on public.platform_addons for select to authenticated
  using (app.user_role() = 'platform_admin');

create table if not exists public.structure_addons (
  structure_id uuid not null references public.structures (id) on delete cascade,
  addon_id uuid not null references public.platform_addons (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (structure_id, addon_id)
);
alter table public.structure_addons enable row level security;
alter table public.structure_addons force row level security;
revoke all on public.structure_addons from public, anon;
grant select on public.structure_addons to authenticated;
drop policy if exists structure_addons_select on public.structure_addons;
create policy structure_addons_select on public.structure_addons for select to authenticated
  using (app.user_role() = 'platform_admin');

-- ---------- Facturation plateforme : numéros, échéances, TVA, coupons, paiements, avoirs
alter table public.platform_invoices
  add column if not exists invoice_number text,
  add column if not exists due_at timestamptz,
  add column if not exists payment_method text,
  add column if not exists provider text,
  add column if not exists provider_reference text,
  add column if not exists billing_name text check (billing_name is null or char_length(billing_name) <= 200),
  add column if not exists billing_address text check (billing_address is null or char_length(billing_address) <= 500),
  add column if not exists original_amount integer check (original_amount is null or original_amount >= 0),
  add column if not exists discount_amount integer not null default 0 check (discount_amount >= 0),
  add column if not exists vat_rate integer not null default 0 check (vat_rate between 0 and 100),
  add column if not exists vat_amount integer not null default 0 check (vat_amount >= 0),
  add column if not exists note text check (note is null or char_length(note) <= 1000),
  add column if not exists coupon_id uuid;

create unique index if not exists platform_invoices_invoice_number_uniq
  on public.platform_invoices (invoice_number) where invoice_number is not null;

create table if not exists public.platform_coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null check (char_length(btrim(code)) between 3 and 40),
  description text check (description is null or char_length(description) <= 300),
  discount_type text not null default 'percent' check (discount_type in ('percent', 'amount')),
  discount_value integer not null check (discount_value >= 0),
  max_uses integer check (max_uses is null or max_uses > 0),
  used_count integer not null default 0 check (used_count >= 0),
  expires_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (discount_type <> 'percent' or discount_value <= 100)
);
create unique index if not exists platform_coupons_code_uniq on public.platform_coupons (lower(code));
alter table public.platform_coupons enable row level security;
alter table public.platform_coupons force row level security;
revoke all on public.platform_coupons from public, anon;
grant select, insert, update, delete on public.platform_coupons to authenticated;
drop policy if exists platform_coupons_admin on public.platform_coupons;
create policy platform_coupons_admin on public.platform_coupons for all to authenticated
  using (app.user_role() = 'platform_admin') with check (app.user_role() = 'platform_admin');

create table if not exists public.platform_payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.platform_invoices (id) on delete cascade,
  client_reference text not null unique check (char_length(client_reference) between 3 and 255),
  amount integer not null check (amount > 0),
  session_id text,
  status text not null default 'pending' check (status in ('pending', 'succeeded', 'failed', 'expired')),
  provider text not null default 'wave',
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists platform_payments_invoice_idx on public.platform_payments (invoice_id, created_at desc);
alter table public.platform_payments enable row level security;
alter table public.platform_payments force row level security;
revoke all on public.platform_payments from public, anon, authenticated;
grant select, insert, update, delete on public.platform_payments to service_role;

create table if not exists public.platform_credit_notes (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.platform_invoices (id) on delete restrict,
  amount integer not null check (amount > 0),
  reason text not null check (char_length(btrim(reason)) >= 3 and char_length(reason) <= 500),
  refund boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now()
);
alter table public.platform_credit_notes enable row level security;
alter table public.platform_credit_notes force row level security;
revoke all on public.platform_credit_notes from public, anon;
grant select on public.platform_credit_notes to authenticated;
drop policy if exists platform_credit_notes_select on public.platform_credit_notes;
create policy platform_credit_notes_select on public.platform_credit_notes for select to authenticated
  using (app.user_role() = 'platform_admin');

create table if not exists public.platform_billing_reminders (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid references public.platform_invoices (id) on delete cascade,
  structure_id uuid references public.structures (id) on delete cascade,
  kind text not null check (kind in ('j-7', 'j-3', 'j-1', 'expire', 'invoice_due', 'failed_payment', 'renewal')),
  sent_at timestamptz not null default now(),
  channel text not null default 'in_app' check (channel in ('in_app', 'email')),
  unique (invoice_id, kind, channel)
);
alter table public.platform_billing_reminders enable row level security;
alter table public.platform_billing_reminders force row level security;
revoke all on public.platform_billing_reminders from public, anon, authenticated;
grant select, insert on public.platform_billing_reminders to service_role;

-- ---------- Annonces / fonctionnalités
create table if not exists public.platform_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  body text check (body is null or char_length(body) <= 5000),
  audience text not null default 'all' check (audience in ('all', 'structure_admin', 'cashier', 'docteur', 'platform_admin')),
  structure_id uuid references public.structures (id) on delete cascade,
  active boolean not null default true,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);
create index if not exists platform_announcements_active_idx on public.platform_announcements (active, starts_at desc);
alter table public.platform_announcements enable row level security;
alter table public.platform_announcements force row level security;
revoke all on public.platform_announcements from public, anon;
grant select on public.platform_announcements to authenticated;
drop policy if exists platform_announcements_read on public.platform_announcements;
create policy platform_announcements_read on public.platform_announcements for select to authenticated
  using (
    app.user_role() = 'platform_admin'
    or (
      active
      and starts_at <= now()
      and (ends_at is null or ends_at > now())
      and (structure_id is null or structure_id = app.user_structure_id())
      and (audience = 'all' or audience = app.user_role())
    )
  );

create table if not exists public.platform_feature_flags (
  key text primary key check (key ~ '^[a-z0-9_]+$'),
  enabled boolean not null default false,
  description text check (description is null or char_length(description) <= 300),
  audience text not null default 'all' check (audience in ('all', 'structure_admin', 'cashier', 'docteur', 'platform_admin')),
  updated_at timestamptz not null default now()
);
alter table public.platform_feature_flags enable row level security;
alter table public.platform_feature_flags force row level security;
revoke all on public.platform_feature_flags from public, anon;
grant select on public.platform_feature_flags to authenticated;
drop policy if exists platform_feature_flags_read on public.platform_feature_flags;
create policy platform_feature_flags_read on public.platform_feature_flags for select to authenticated
  using (app.user_role() is not null);

insert into public.platform_feature_flags (key, enabled, description)
values
  ('maintenance_mode', false, 'Mode maintenance : accès restreint aux Super Admins'),
  ('read_only_mode', false, 'Mode lecture seule'),
  ('new_dashboard', false, 'Nouveaux tableaux de bord'),
  ('support_attachments', false, 'Pièces jointes support (infrastructure stockage requise)')
on conflict (key) do nothing;

-- ---------- Support enrichi
alter table public.support_tickets
  add column if not exists assigned_to uuid references public.profiles (id) on delete set null,
  add column if not exists category text check (category is null or char_length(category) <= 60),
  add column if not exists tags text[] not null default '{}',
  add column if not exists sla_due_at timestamptz,
  add column if not exists first_response_at timestamptz,
  add column if not exists resolved_at timestamptz,
  add column if not exists escalated_at timestamptz,
  add column if not exists merged_into_id uuid references public.support_tickets (id) on delete set null,
  add column if not exists satisfaction integer check (satisfaction is null or satisfaction between 1 and 5),
  add column if not exists reopened_at timestamptz;

create index if not exists support_tickets_assigned_idx on public.support_tickets (assigned_to, status, sla_due_at);
create index if not exists support_tickets_status_idx on public.support_tickets (status, priority, created_at desc);

alter table public.support_messages
  add column if not exists kind text not null default 'reply' check (kind in ('reply', 'internal_note')),
  add column if not exists attachments jsonb not null default '[]'::jsonb;

grant update (
  status, assigned_to, category, tags, priority, sla_due_at, escalated_at,
  merged_into_id, satisfaction, reopened_at, first_response_at, resolved_at, updated_at
) on public.support_tickets to authenticated;

create table if not exists public.support_templates (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 5000),
  category text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.support_templates enable row level security;
alter table public.support_templates force row level security;
revoke all on public.support_templates from public, anon;
grant select on public.support_templates to authenticated;
drop policy if exists support_templates_read on public.support_templates;
create policy support_templates_read on public.support_templates for select to authenticated
  using (app.user_role() = 'platform_admin');

-- ---------- Observabilité
create table if not exists public.system_errors (
  id bigint generated always as identity primary key,
  message text not null check (char_length(message) <= 2000),
  stack text check (stack is null or char_length(stack) <= 8000),
  route text check (route is null or char_length(route) <= 500),
  digest text check (digest is null or char_length(digest) <= 200),
  context jsonb not null default '{}'::jsonb,
  level text not null default 'error' check (level in ('info', 'warning', 'error', 'fatal')),
  created_at timestamptz not null default now()
);
create index if not exists system_errors_created_idx on public.system_errors (created_at desc);
create index if not exists system_errors_route_idx on public.system_errors (route, created_at desc);
alter table public.system_errors enable row level security;
alter table public.system_errors force row level security;
revoke all on public.system_errors from public, anon;
grant select on public.system_errors to authenticated;
grant insert, select on public.system_errors to service_role;
drop policy if exists system_errors_select on public.system_errors;
create policy system_errors_select on public.system_errors for select to authenticated
  using (app.user_role() = 'platform_admin');

create table if not exists public.system_backups (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('database', 'files', 'check', 'restore_test')),
  status text not null check (status in ('ok', 'failed', 'pending')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  location text,
  checksum text,
  details jsonb not null default '{}'::jsonb
);
alter table public.system_backups enable row level security;
alter table public.system_backups force row level security;
revoke all on public.system_backups from public, anon, authenticated;
grant select, insert, update on public.system_backups to service_role;

create table if not exists public.api_rate_limit_events (
  id bigint generated always as identity primary key,
  key text not null,
  created_at timestamptz not null default now()
);
alter table public.api_rate_limit_events enable row level security;
alter table public.api_rate_limit_events force row level security;
revoke all on public.api_rate_limit_events from public, anon, authenticated;
grant select, insert, delete on public.api_rate_limit_events to service_role;

-- ---------- RGPD : journal des exports / anonymisation
create table if not exists public.rgpd_requests (
  id uuid primary key default gen_random_uuid(),
  structure_id uuid references public.structures (id) on delete set null,
  requested_by uuid,
  kind text not null check (kind in ('export', 'anonymize', 'delete', 'rectify', 'access')),
  status text not null default 'done' check (status in ('pending', 'done', 'rejected', 'failed')),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.rgpd_requests enable row level security;
alter table public.rgpd_requests force row level security;
revoke all on public.rgpd_requests from public, anon;
grant select on public.rgpd_requests to authenticated;
drop policy if exists rgpd_requests_select on public.rgpd_requests;
create policy rgpd_requests_select on public.rgpd_requests for select to authenticated
  using (app.user_role() = 'platform_admin');

-- ---------- `is_default` atomique pour modèles de facture
create or replace function public.set_invoice_template_default(p_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_role text := app.user_role();
  v_user_structure uuid := app.user_structure_id();
  v_structure uuid;
begin
  if v_role is null or v_role not in ('structure_admin', 'platform_admin') then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if p_id is null then
    raise exception 'Identifiant manquant' using errcode = '22023';
  end if;

  select structure_id into v_structure
    from public.invoice_templates
   where id = p_id
   for update;
  if not found then
    raise exception 'Modèle introuvable' using errcode = 'P0002';
  end if;
  if v_role <> 'platform_admin' and v_structure is distinct from v_user_structure then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;

  update public.invoice_templates
     set is_default = false
   where structure_id = v_structure and id <> p_id;

  update public.invoice_templates
     set is_default = true
   where id = p_id and structure_id = v_structure;

  if not found then
    raise exception 'Modèle introuvable' using errcode = 'P0002';
  end if;
end $$;

grant execute on function public.set_invoice_template_default(uuid) to authenticated;
revoke execute on function public.set_invoice_template_default(uuid) from anon;
