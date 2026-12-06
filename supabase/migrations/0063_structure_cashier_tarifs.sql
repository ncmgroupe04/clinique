-- 0063 : autorisations caissier, séparées, pour ajouter/modifier les tarifs.
alter table public.structures
  add column if not exists cashier_can_manage_tarifs_soins boolean not null default false,
  add column if not exists cashier_can_manage_tarifs_tickets boolean not null default false;
