-- 0079 : fusion des tarifs tickets en doublon.
--
-- Le flux « Autre service » a créé plusieurs lignes pour un même nom (souvent
-- à 0 F). On conserve un tarif canonique par structure et par nom (insensible à
-- la casse) et on archive les autres : ils disparaissent des listes, mais les
-- tickets existants gardent leur nom et leur prix copies.
--
-- Priorité du tarif conservé : actif, puis prix renseigné (> 0), puis le plus
-- récent. Aucune ligne n'est supprimée physiquement.

with ranked as (
  select
    id,
    row_number() over (
      partition by structure_id, lower(btrim(name))
      order by
        case when active then 0 else 1 end,
        case when price > 0 then 0 else 1 end,
        created_at desc,
        id
    ) as rn
  from public.services
  where deleted_at is null
)
update public.services s
   set active = false,
       deleted_at = now()
  from ranked r
 where s.id = r.id
   and r.rn > 1;

-- Empêche la réapparition de doublons exacts pour une structure.
create unique index if not exists services_structure_name_unique_idx
  on public.services (structure_id, lower(btrim(name)))
  where deleted_at is null;
