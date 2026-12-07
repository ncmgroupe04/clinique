-- 0069 : anonymisation RGPD structure (append-only conservé, données identifiantes masquées).

create or replace function app.tickets_guard() returns trigger
language plpgsql set search_path = ''
as $$
begin
  -- Bypass RGPD strictement limité à `patient_name`; tous les autres champs
  -- restent soumis aux protections `0001` / `0012`.
  if current_setting('app.rgpd_anonymize', true) = 'true'
     and new.structure_id is not distinct from old.structure_id
     and new.year is not distinct from old.year
     and new.number is not distinct from old.number
     and new.service_id is not distinct from old.service_id
     and new.service_name is not distinct from old.service_name
     and new.unit_price is not distinct from old.unit_price
     and new.quantity is not distinct from old.quantity
     and new.patient_name is distinct from old.patient_name
     and new.created_by is not distinct from old.created_by
     and new.created_at is not distinct from old.created_at
     and new.status is not distinct from old.status
     and new.cancel_reason is not distinct from old.cancel_reason
  then return new; end if;

  if new.structure_id is distinct from old.structure_id
     or new.year is distinct from old.year
     or new.number is distinct from old.number
     or new.service_id is distinct from old.service_id
     or new.service_name is distinct from old.service_name
     or new.unit_price is distinct from old.unit_price
     or new.quantity is distinct from old.quantity
     or new.patient_name is distinct from old.patient_name
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'Champ de ticket non modifiable' using errcode = '42501';
  end if;
  if old.status = 'annule' and new.status = 'annule' and new.cancel_reason is distinct from old.cancel_reason then
    raise exception 'Motif d''annulation non modifiable' using errcode = '42501';
  end if;
  -- La restauration (annulé -> actif) est autorisée ; elle efface le motif.
  if old.status = 'annule' and new.status = 'actif' then
    new.cancel_reason := null;
  end if;
  if old.status = 'actif' and new.status = 'annule' and (new.cancel_reason is null or char_length(btrim(new.cancel_reason)) < 3) then
    raise exception 'Motif requis' using errcode = '22023';
  end if;
  return new;
end $$;

create or replace function public.anonymize_structure_rgpd(p_structure_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if current_setting('request.jwt.claim.role', true) is distinct from 'service_role'
     and app.user_role() is distinct from 'platform_admin' then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if not exists (select 1 from public.structures where id = p_structure_id) then
    raise exception 'Structure introuvable' using errcode = 'P0002';
  end if;

  perform set_config('app.rgpd_anonymize', 'true', true);

  update public.structures
     set contact_email = null,
         phone = null,
         address = null,
         header_text = null,
         internal_notes = null,
         billing_name = null,
         billing_address = null
   where id = p_structure_id;

  update public.tickets set patient_name = 'Patient anonymisé' where structure_id = p_structure_id;
  update public.invoices set patient_name = 'Patient anonymisé' where structure_id = p_structure_id;

  if to_regclass('public.patients') is not null then
    execute 'update public.patients set full_name = ''Patient anonymisé'', phone = null, patient_age = null, notes = null where structure_id = $1' using p_structure_id;
  end if;

  if to_regclass('public.appointments') is not null then
    execute 'update public.appointments set patient_name = ''Patient anonymisé'', patient_age = null, motif = null, notes = null where structure_id = $1' using p_structure_id;
  end if;

  if to_regclass('public.prescriptions') is not null then
    execute 'update public.prescriptions set patient_name = ''Patient anonymisé'', patient_age = null where structure_id = $1' using p_structure_id;
  end if;

  -- Les renseignements santé dans prescription_items sont conservés si la
  -- prescription doit rester légale ; seuls les identifiants patient sont masqués.
  perform set_config('app.rgpd_anonymize', 'false', true);
end $$;

grant execute on function public.anonymize_structure_rgpd(uuid) to service_role;
revoke execute on function public.anonymize_structure_rgpd(uuid) from public, anon, authenticated;
