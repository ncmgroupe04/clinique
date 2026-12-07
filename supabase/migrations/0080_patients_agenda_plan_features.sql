-- 0080 : Patients et Agenda deviennent des fonctionnalités de formule.
--
-- Essentiel : facturation de base, sans dossiers patients ni agenda.
-- Standard / Pro / Formule Ami : les deux modules.
-- Les formules personnalisées restent configurables depuis Admin > Formules.

update public.subscription_plans
set features = array(
  select f
  from unnest(features) as f
  where f not in ('patients', 'agenda')
)
where name = 'Essentiel';

update public.subscription_plans
set features = features || array(
  select f
  from unnest(array['patients', 'agenda']) as f
  where not (f = any(features))
)
where name in ('Standard', 'Pro', 'Formule Ami');
