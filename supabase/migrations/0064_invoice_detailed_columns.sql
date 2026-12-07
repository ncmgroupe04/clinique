-- 0064 : le tableau détaillé standard reprend exactement la présentation de
-- l'aperçu avant enregistrement (Soin, Date, Cotation, Qté, Prix unit., Total).
-- Les modèles encore vierges (colonne « DESIGNATIONS » historique) sont mis à
-- jour ; un modèle personnalisé par la structure n'est jamais réécrit.

do $$
declare
  v_legacy jsonb := jsonb_build_array(
    jsonb_build_object('key', 'quantite', 'label', 'QTE', 'source', 'quantite', 'visible', true, 'span', 1),
    jsonb_build_object('key', 'designations', 'label', 'DESIGNATIONS', 'source', 'texte', 'visible', true, 'span', 1),
    jsonb_build_object('key', 'prix_unitaire', 'label', 'P. UNITAIRE', 'source', 'prix_unitaire', 'visible', true, 'span', 1),
    jsonb_build_object('key', 'total', 'label', 'P. TOTAL', 'source', 'total', 'visible', true, 'span', 1)
  );
  v_standard jsonb := jsonb_build_array(
    jsonb_build_object('key', 'label', 'label', 'Soin', 'source', 'label', 'visible', true, 'span', 1),
    jsonb_build_object('key', 'date', 'label', 'Date', 'source', 'date', 'visible', true, 'span', 1),
    jsonb_build_object('key', 'cotation', 'label', 'Cotation', 'source', 'cotation', 'visible', true, 'span', 1),
    jsonb_build_object('key', 'quantite', 'label', 'Qté', 'source', 'quantite', 'visible', true, 'span', 1),
    jsonb_build_object('key', 'prix_unitaire', 'label', 'Prix unit.', 'source', 'prix_unitaire', 'visible', true, 'span', 1),
    jsonb_build_object('key', 'total', 'label', 'Total', 'source', 'total', 'visible', true, 'span', 1)
  );
begin
  update public.print_templates
     set settings = jsonb_set(settings, '{columns}', v_standard)
   where kind = 'facture'
     and settings -> 'columns' = v_legacy;

  if to_regclass('public.invoice_templates') is not null then
    update public.invoice_templates
       set settings = jsonb_set(settings, '{columns}', v_standard)
     where settings -> 'columns' = v_legacy;
  end if;
end $$;

-- Même tableau standard pour toute nouvelle structure.
create or replace function app.init_structure_invoice_table() returns trigger
language plpgsql security definer set search_path = ''
as $fn$
declare
  v_settings jsonb := jsonb_build_object(
    'title', 'Facture',
    'number_prefix', '',
    'show_date', true,
    'show_indice', true,
    'show_quantity', true,
    'show_unit_price', true,
    'show_discount', true,
    'show_advance', true,
    'show_stamp', true,
    'show_logo', true,
    'doctor_name', '',
    'practice_line', '',
    'intro_text', '',
    'legal_footer', '',
    'merge_rows', true,
    'columns', jsonb_build_array(
      jsonb_build_object('key', 'label', 'label', 'Soin', 'source', 'label', 'visible', true, 'span', 1),
      jsonb_build_object('key', 'date', 'label', 'Date', 'source', 'date', 'visible', true, 'span', 1),
      jsonb_build_object('key', 'cotation', 'label', 'Cotation', 'source', 'cotation', 'visible', true, 'span', 1),
      jsonb_build_object('key', 'quantite', 'label', 'Qté', 'source', 'quantite', 'visible', true, 'span', 1),
      jsonb_build_object('key', 'prix_unitaire', 'label', 'Prix unit.', 'source', 'prix_unitaire', 'visible', true, 'span', 1),
      jsonb_build_object('key', 'total', 'label', 'Total', 'source', 'total', 'visible', true, 'span', 1)
    ),
    'extra_rows', jsonb_build_array()
  );
begin
  insert into public.print_templates (structure_id, kind, header_text, footer_text, settings)
  values (new.id, 'facture', 'Facture', 'Merci de votre confiance', v_settings)
  on conflict (structure_id, kind) do nothing;

  if to_regclass('public.invoice_templates') is not null then
    insert into public.invoice_templates (structure_id, name, settings, is_default)
    select new.id, 'Modèle par défaut', v_settings, true
    where not exists (
      select 1 from public.invoice_templates t where t.structure_id = new.id
    );
  end if;
  return new;
end;
$fn$;
