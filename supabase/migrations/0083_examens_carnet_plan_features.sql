-- 0083 : Examens et Carnet patient deviennent des fonctionnalités de formule.
--
-- Essentiel reste la facturation de base. Standard et Pro incluent les deux
-- modules, comme Patients et Agenda (cf. 0080), et Formule Ami suit.
-- Les formules personnalisées restent configurables depuis Admin > Formules.

update public.subscription_plans
set features = features || array(
  select f
  from unnest(array['examens', 'carnet']) as f
  where not (f = any(features))
)
where name in ('Standard', 'Pro', 'Formule Ami');
