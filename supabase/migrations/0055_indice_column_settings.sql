-- 0055 : séparer les colonnes « Indice » et « Cotation » dans les modèles
-- d'impression existants. Les colonnes étiquetées Indice qui pointaient sur
-- la cotation passent à la nouvelle source « indice ».
do $$
declare
  t record;
  cols jsonb;
begin
  for t in
    select structure_id, kind, settings from public.print_templates
     where kind = 'facture' and settings ? 'columns'
       and exists (
         select 1 from jsonb_array_elements(settings->'columns') c
          where c->>'source' = 'cotation' and lower(c->>'label') like '%indice%'
       )
       and not exists (
         select 1 from jsonb_array_elements(settings->'columns') c
          where c->>'source' = 'indice'
       )
  loop
    select jsonb_agg(
      case
        when c->>'source' = 'cotation' and lower(c->>'label') like '%indice%'
          then jsonb_set(c, '{source}', '"indice"'::jsonb)
        else c
      end
    ) into cols
    from jsonb_array_elements(t.settings->'columns') c;

    update public.print_templates
       set settings = jsonb_set(settings, '{columns}', cols)
     where structure_id = t.structure_id and kind = t.kind;
  end loop;

  for t in
    select id, settings from public.invoice_templates
     where settings ? 'columns'
       and exists (
         select 1 from jsonb_array_elements(settings->'columns') c
          where c->>'source' = 'cotation' and lower(c->>'label') like '%indice%'
       )
       and not exists (
         select 1 from jsonb_array_elements(settings->'columns') c
          where c->>'source' = 'indice'
       )
  loop
    select jsonb_agg(
      case
        when c->>'source' = 'cotation' and lower(c->>'label') like '%indice%'
          then jsonb_set(c, '{source}', '"indice"'::jsonb)
        else c
      end
    ) into cols
    from jsonb_array_elements(t.settings->'columns') c;

    update public.invoice_templates
       set settings = jsonb_set(settings, '{columns}', cols)
     where id = t.id;
  end loop;
end $$;
