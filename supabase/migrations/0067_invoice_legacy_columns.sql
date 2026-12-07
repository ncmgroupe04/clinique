-- 0067 : reprendre les dispositions historiques 0039 / 0043 sans toucher aux colonnes personnalisées.

do $$
declare
  v_standard jsonb := jsonb_build_array(
    jsonb_build_object('key','label','label','Soin','source','label','visible',true,'span',1),
    jsonb_build_object('key','date','label','Date','source','date','visible',true,'span',1),
    jsonb_build_object('key','cotation','label','Cotation','source','cotation','visible',true,'span',1),
    jsonb_build_object('key','quantite','label','Qté','source','quantite','visible',true,'span',1),
    jsonb_build_object('key','prix_unitaire','label','Prix unit.','source','prix_unitaire','visible',true,'span',1),
    jsonb_build_object('key','total','label','Total','source','total','visible',true,'span',1)
  );
  v_legacy_0043 jsonb := jsonb_build_array(
    jsonb_build_object('key','quantite','label','QTE','source','quantite','visible',true,'span',1),
    jsonb_build_object('key','designations','label','DESIGNATIONS','source','texte','visible',true,'span',1),
    jsonb_build_object('key','prix_unitaire','label','P. UNITAIRE','source','prix_unitaire','visible',true,'span',1),
    jsonb_build_object('key','total','label','P. TOTAL','source','total','visible',true,'span',1)
  );
  v_legacy_0039 jsonb := jsonb_build_array(
    jsonb_build_object('key','patient','label','Patients','source','patient','visible',true,'span',1),
    jsonb_build_object('key','date','label','Date','source','date','visible',true,'span',1),
    jsonb_build_object('key','dents','label','Dents','source','dents','visible',false,'span',1),
    jsonb_build_object('key','actes','label','Actes','source','label','visible',true,'span',1),
    jsonb_build_object('key','indice','label','Indice','source','indice','visible',true,'span',1),
    jsonb_build_object('key','montant','label','Montant','source','total','visible',true,'span',1)
  );
begin
  -- Déjà couvert par 0064, repris ici pour que 0067 soit auto-suffisant.
  update public.print_templates
     set settings = jsonb_set(settings, '{columns}', v_standard)
   where kind = 'facture'
     and (settings->'columns' = v_legacy_0043 or settings->'columns' = v_legacy_0039);

  update public.print_templates
     set settings = jsonb_set(settings, '{columns}', v_standard)
   where kind = 'facture'
     and (settings->'columns' is null or settings->'columns' = '[]'::jsonb);

  update public.invoice_templates
     set settings = jsonb_set(settings, '{columns}', v_standard)
   where settings->'columns' = v_legacy_0043
      or settings->'columns' = v_legacy_0039;

  update public.invoice_templates
     set settings = jsonb_set(settings, '{columns}', v_standard)
   where settings->'columns' is null
      or settings->'columns' = '[]'::jsonb;
end $$;
