-- 0058 : réparation de create_prescription après la régression introduite par 0052.
-- 0052 a réécrit la fonction publique en insérant dans prescriptions.created_by
-- et prescriptions.reference, deux colonnes absentes de la table (elle utilise
-- doctor_id et n'a pas de référence). Résultat : « column created_by of relation
-- prescriptions does not exist » à chaque impression d'ordonnance.
-- On réapplique une fonction sûre (rôles, abonnement, bornes) compatible avec
-- le schéma réel.

create or replace function public.create_prescription(
  p_patient_name text,
  p_patient_age text default null,
  p_items jsonb default '[]'::jsonb
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := app.user_role();
  v_structure uuid := app.user_structure_id();
  v_active boolean;
  v_suspended boolean;
  v_ends timestamptz;
  v_prescription_id uuid;
  v_item jsonb;
  v_duration integer;
  v_quantity integer;
  v_order integer := 0;
begin
  if v_role is null or v_role not in ('structure_admin', 'docteur') or v_structure is null then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;

  select active, suspended, subscription_ends_at into v_active, v_suspended, v_ends
    from public.structures where id = v_structure;
  if not coalesce(v_active, false) or coalesce(v_suspended, false)
     or (v_ends is not null and v_ends < now()) then
    raise exception 'Abonnement inactif' using errcode = '42501';
  end if;

  if p_patient_name is null or char_length(btrim(p_patient_name)) = 0 then
    raise exception 'Nom du patient requis' using errcode = '22023';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Ordonnance invalide' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 100 then
    raise exception 'Nombre de lignes invalide' using errcode = '22023';
  end if;

  insert into public.prescriptions (structure_id, patient_name, patient_age, doctor_id)
  values (
    v_structure,
    left(btrim(p_patient_name), 200),
    left(nullif(btrim(coalesce(p_patient_age, '')), ''), 20),
    auth.uid()
  )
  returning id into v_prescription_id;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_order := v_order + 1;
    v_duration := nullif(v_item->>'duration_days', '')::integer;
    v_quantity := nullif(v_item->>'quantity', '')::integer;
    if v_duration is not null and (v_duration < 1 or v_duration > 365) then
      raise exception 'Durée de traitement invalide' using errcode = '22023';
    end if;
    if v_quantity is not null and (v_quantity < 1 or v_quantity > 100) then
      raise exception 'Quantité invalide' using errcode = '22023';
    end if;

    insert into public.prescription_items
      (prescription_id, label, posology, duration_days, quantity, sort_order)
    values (
      v_prescription_id,
      left(coalesce(v_item->>'label', ''), 200),
      left(coalesce(v_item->>'posology', ''), 200),
      v_duration,
      v_quantity,
      coalesce((v_item->>'sort_order')::integer, v_order)
    );
  end loop;

  insert into public.audit_log (structure_id, user_id, action, prescription_id)
  values (v_structure, auth.uid(), 'prescription_create', v_prescription_id);

  return v_prescription_id;
end;
$$;

revoke all on function public.create_prescription(text, text, jsonb) from public, anon;
grant execute on function public.create_prescription(text, text, jsonb) to authenticated;
