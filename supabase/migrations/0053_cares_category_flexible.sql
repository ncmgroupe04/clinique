-- 0053 : les catégories de soins sont définies par chaque structure
-- (care_categories). La contrainte rigide héritée empêchait d'assigner un soin
-- à une catégorie personnalisée comme CONSULTATION ou SOIN CONSERVATEURS.
alter table public.cares drop constraint if exists cares_category_check;

-- La validité du slug est déjà vérifiée par careSchema côté application.
