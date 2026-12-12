-- 0088 : Documents rejoint Standard et Pro ; Examens et Carnet patient passent en Pro.
--
-- Objectif produit : Essentiel voit Documents mais ne peut pas l'ouvrir
-- (le cadenas de navigation s'appuie sur l'absence de la fonctionnalité).
-- Standard garde la facturation, les patients et l'agenda, mais perd les
-- modules cliniques avancés (Examens, Carnet patient) au profit de Pro.
-- Pro et Formule Ami récupèrent Documents en plus d'Examens et Carnet.
--
-- Les formules personnalisées restent configurables depuis Admin > Formules.

-- 1. Documents ne doit jamais être ouvert à Essentiel.
update public.subscription_plans
set features = array(
  select f
  from unnest(features) as f
  where f <> 'documents'
)
where name = 'Essentiel';

-- 2. Documents inclus dans Standard, Pro et Formule Ami.
update public.subscription_plans
set features = features || array(
  select f
  from unnest(array['documents']) as f
  where not (f = any(features))
)
where name in ('Standard', 'Pro', 'Formule Ami');

-- 3. Examens et Carnet patient deviennent des arguments de Pro.
update public.subscription_plans
set features = array(
  select f
  from unnest(features) as f
  where f not in ('examens', 'carnet')
)
where name = 'Standard';

update public.subscription_plans
set features = features || array(
  select f
  from unnest(array['examens', 'carnet']) as f
  where not (f = any(features))
)
where name in ('Pro', 'Formule Ami');
