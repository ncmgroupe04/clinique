-- 0074 : contraintes formules + validation numérique (sans corriger données existantes).

alter table public.subscription_plans
  add constraint subscription_plans_monthly_price_nonnegative check (monthly_price >= 0) not valid;
alter table public.subscription_plans validate constraint subscription_plans_monthly_price_nonnegative;

/* registration_fee >=0 est déjà garanti par 0066. */

alter table public.subscription_plans
  add constraint subscription_plans_duration_days_positive check (duration_days >= 1) not valid;
alter table public.subscription_plans validate constraint subscription_plans_duration_days_positive;
