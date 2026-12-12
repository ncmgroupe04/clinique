-- 0091 : Standard récupère Documents, Examens et Carnet patient.
--
-- Correctif de 0088, qui avait retiré Examens et Carnet patient de Standard
-- pour les réserver à Pro. La direction produit demande que ces trois modules
-- soient de nouveau disponibles dans Standard.
-- Essentiel reste sans accès : les modules y sont visibles avec un cadenas.
-- Pro et Formule Ami conservent l'ensemble des fonctionnalités.

-- 1. Standard : ajouter les trois modules s'ils manquent.
update public.subscription_plans
set features = features || array(
  select f
  from unnest(array['documents', 'examens', 'carnet']) as f
  where not (f = any(features))
)
where name = 'Standard';

-- 2. Pro et Formule Ami : s'assurer qu'ils les ont aussi.
update public.subscription_plans
set features = features || array(
  select f
  from unnest(array['documents', 'examens', 'carnet']) as f
  where not (f = any(features))
)
where name in ('Pro', 'Formule Ami');

-- 3. Essentiel : aucun de ces modules (le cadenas repose sur leur absence).
update public.subscription_plans
set features = array(
  select f
  from unnest(features) as f
  where f not in ('documents', 'examens', 'carnet')
)
where name = 'Essentiel';
