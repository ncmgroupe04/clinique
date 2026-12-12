-- 0086 : formule demandée lors d'une déclaration de paiement.
-- Le propriétaire peut choisir une autre formule que la sienne ; l'admin
-- voit ainsi quelle formule appliquer quand il valide le paiement.

alter table public.structures
  add column if not exists renewal_plan_id uuid references public.subscription_plans(id) on delete set null;
