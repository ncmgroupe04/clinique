-- 0052 : bornes de validation des ordonnances et cohérence des avoirs de caisse.
--  - create_prescription refuse un nombre de lignes ou des quantités abusifs ;
--  - les avoirs d'annulation sont datés de l'encaissement d'origine, afin que
--    la caisse compense l'encaissement et l'avoir dans la même période.

create or replace function public.create_prescription(
  p_patient_name text,
  p_patient_age text default null,
  p_items jsonb default '[]'::jsonb
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_role text := app.user_role();
  v_structure uuid := app.user_structure_id();
  v_prescription_id uuid;
  v_item jsonb;
  v_duration integer;
  v_quantity integer;
begin
  if v_role is null or v_role not in ('structure_admin', 'docteur') or v_structure is null then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Ordonnance invalide' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 100 then
    raise exception 'Nombre de lignes invalide' using errcode = '22023';
  end if;

  insert into public.prescriptions (structure_id, patient_name, patient_age, created_by, reference)
  values (v_structure, left(coalesce(p_patient_name, 'Patient'), 200),
          left(p_patient_age, 20), auth.uid(),
          'ORD-' || to_char(now(), 'YYYYMMDD') || '-' || substr(gen_random_uuid()::text, 1, 8))
  returning id into v_prescription_id;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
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
    values
      (v_prescription_id, left(coalesce(v_item->>'label', ''), 300),
       left(coalesce(v_item->>'posology', ''), 200), v_duration, v_quantity,
       coalesce((v_item->>'sort_order')::integer, 1));
  end loop;

  return v_prescription_id;
end;
$$;

revoke all on function public.create_prescription(text, text, jsonb) from public, anon;
grant execute on function public.create_prescription(text, text, jsonb) to authenticated;

-- Les contre-écritures reprennent la date de l'encaissement annulé.
create or replace function app.ticket_reversal_on_cancel() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_paid_at timestamptz;
begin
  if old.advance > 0 then
    select min(p.paid_at) into v_paid_at from public.payments p
     where p.ticket_id = old.id and p.kind = 'encaissement';
    insert into public.payments (structure_id, ticket_id, amount, method, paid_at, note, created_by, kind)
    values (old.structure_id, old.id, old.advance, 'especes',
            coalesce(v_paid_at, now()),
            'Avoir — annulation : ' || coalesce(new.cancel_reason, ''),
            coalesce(auth.uid(), (select p.id from public.profiles p where p.structure_id = old.structure_id limit 1)),
            'avoir');
  end if;
  return new;
end;
$$;

create or replace function app.invoice_reversal_on_cancel() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_paid_at timestamptz;
begin
  if old.advance > 0 then
    select min(p.paid_at) into v_paid_at from public.payments p
     where p.invoice_id = old.id and p.kind = 'encaissement';
    insert into public.payments (structure_id, invoice_id, amount, method, paid_at, note, created_by, kind)
    values (old.structure_id, old.id, old.advance, 'especes',
            coalesce(v_paid_at, now()),
            'Avoir — annulation : ' || coalesce(new.cancel_reason, ''),
            coalesce(auth.uid(), (select p.id from public.profiles p where p.structure_id = old.structure_id limit 1)),
            'avoir');
  end if;
  return new;
end;
$$;
