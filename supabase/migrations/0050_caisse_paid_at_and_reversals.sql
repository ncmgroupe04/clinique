-- 0050 : fiabilité financière de la caisse.
--  - chaque encaissement (y compris l'avance initiale) est une ligne de paiement
--    datée de `paid_at`, et non du created_at du document ;
--  - l'annulation d'un document encaissé génère un avoir (réversal) ;
--  - add_payment vérifie l'état de la structure et la date pour les caissiers.

alter table public.payments add column if not exists kind text not null default 'encaissement';
alter table public.payments drop constraint if exists payments_kind_chk;
alter table public.payments add constraint payments_kind_chk
  check (kind in ('encaissement', 'avoir'));

-- Rattrapage des avances initiales déjà enregistrées avant cette migration.
insert into public.payments
  (structure_id, ticket_id, amount, method, paid_at, note, created_by, kind)
select t.structure_id, t.id, t.advance, 'especes', t.created_at, 'Avance initiale (régularisation)',
       coalesce(t.created_by, (select p.id from public.profiles p where p.structure_id = t.structure_id limit 1)),
       'encaissement'
  from public.tickets t
 where t.advance > 0
   and not exists (select 1 from public.payments p where p.ticket_id = t.id);

insert into public.payments
  (structure_id, invoice_id, amount, method, paid_at, note, created_by, kind)
select i.structure_id, i.id, i.advance, 'especes', i.created_at, 'Avance initiale (régularisation)',
       coalesce(i.created_by, (select p.id from public.profiles p where p.structure_id = i.structure_id limit 1)),
       'encaissement'
  from public.invoices i
 where i.advance > 0
   and not exists (select 1 from public.payments p where p.invoice_id = i.id);

-- Toute avance future est tracée comme un paiement à la création du document.
create or replace function app.record_ticket_initial_payment() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.advance > 0 then
    insert into public.payments (structure_id, ticket_id, amount, method, paid_at, note, created_by, kind)
    values (new.structure_id, new.id, new.advance, 'especes', now(), 'Avance initiale',
            coalesce(new.created_by, (select p.id from public.profiles p where p.structure_id = new.structure_id limit 1)),
            'encaissement');
  end if;
  return new;
end;
$$;

create or replace function app.record_invoice_initial_payment() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.advance > 0 then
    insert into public.payments (structure_id, invoice_id, amount, method, paid_at, note, created_by, kind)
    values (new.structure_id, new.id, new.advance, 'especes', now(), 'Avance initiale',
            coalesce(new.created_by, (select p.id from public.profiles p where p.structure_id = new.structure_id limit 1)),
            'encaissement');
  end if;
  return new;
end;
$$;

drop trigger if exists tickets_initial_payment on public.tickets;
create trigger tickets_initial_payment after insert on public.tickets
  for each row execute function app.record_ticket_initial_payment();
drop trigger if exists invoices_initial_payment on public.invoices;
create trigger invoices_initial_payment after insert on public.invoices
  for each row execute function app.record_invoice_initial_payment();

-- Annulation : contre-écriture financière du montant déjà encaissé.
create or replace function app.ticket_reversal_on_cancel() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.advance > 0 then
    insert into public.payments (structure_id, ticket_id, amount, method, paid_at, note, created_by, kind)
    values (old.structure_id, old.id, old.advance, 'especes', now(),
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
begin
  if old.advance > 0 then
    insert into public.payments (structure_id, invoice_id, amount, method, paid_at, note, created_by, kind)
    values (old.structure_id, old.id, old.advance, 'especes', now(),
            'Avoir — annulation : ' || coalesce(new.cancel_reason, ''),
            coalesce(auth.uid(), (select p.id from public.profiles p where p.structure_id = old.structure_id limit 1)),
            'avoir');
  end if;
  return new;
end;
$$;

drop trigger if exists tickets_cancel_reversal on public.tickets;
create trigger tickets_cancel_reversal after update of status on public.tickets
  for each row when (new.status = 'annule' and old.status <> 'annule')
  execute function app.ticket_reversal_on_cancel();
drop trigger if exists invoices_cancel_reversal on public.invoices;
create trigger invoices_cancel_reversal after update of status on public.invoices
  for each row when (new.status = 'annule' and old.status <> 'annule')
  execute function app.invoice_reversal_on_cancel();

-- add_payment : mêmes garde-fous que la création de documents.
create or replace function public.add_payment(
  p_ticket_id uuid,
  p_invoice_id uuid,
  p_amount integer,
  p_method text,
  p_note text default null
) returns public.payments
language plpgsql security definer set search_path = ''
as $$
declare
  v_role text := app.user_role();
  v_structure uuid := app.user_structure_id();
  v_active boolean;
  v_suspended boolean;
  v_ends timestamptz;
  v_ticket public.tickets;
  v_invoice public.invoices;
  v_payment public.payments;
begin
  if v_role is null or v_role not in ('structure_admin', 'cashier') or v_structure is null then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  select active, suspended, subscription_ends_at into v_active, v_suspended, v_ends
    from public.structures where id = v_structure;
  if not coalesce(v_active, false) or coalesce(v_suspended, false)
     or (v_ends is not null and v_ends < now()) then
    raise exception 'Abonnement inactif' using errcode = '42501';
  end if;
  if p_method is null or p_method not in ('especes', 'wave', 'orange_money', 'banque', 'autre') then
    raise exception 'Moyen de paiement invalide' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Montant invalide' using errcode = '22023';
  end if;

  if p_ticket_id is not null and p_invoice_id is null then
    select * into v_ticket from public.tickets
     where id = p_ticket_id and structure_id = v_structure for update;
    if not found then raise exception 'Ticket introuvable' using errcode = '22023'; end if;
    if v_ticket.status <> 'actif' then raise exception 'Ticket annulé' using errcode = '22023'; end if;
    if v_role = 'cashier'
       and (v_ticket.created_at at time zone 'UTC')::date <> (now() at time zone 'UTC')::date then
      raise exception 'Accès refusé' using errcode = '42501';
    end if;
    if p_amount > v_ticket.total - v_ticket.advance then
      raise exception 'Montant supérieur au reste à payer' using errcode = '22023';
    end if;
    update public.tickets set advance = advance + p_amount where id = p_ticket_id;
  elsif p_invoice_id is not null and p_ticket_id is null then
    select * into v_invoice from public.invoices
     where id = p_invoice_id and structure_id = v_structure for update;
    if not found then raise exception 'Facture introuvable' using errcode = '22023'; end if;
    if v_invoice.status <> 'actif' then raise exception 'Facture annulée' using errcode = '22023'; end if;
    if v_role = 'cashier'
       and (v_invoice.created_at at time zone 'UTC')::date <> (now() at time zone 'UTC')::date then
      raise exception 'Accès refusé' using errcode = '42501';
    end if;
    if p_amount > v_invoice.total - v_invoice.advance then
      raise exception 'Montant supérieur au reste à payer' using errcode = '22023';
    end if;
    update public.invoices set advance = advance + p_amount where id = p_invoice_id;
  else
    raise exception 'Document invalide' using errcode = '22023';
  end if;

  insert into public.payments (structure_id, ticket_id, invoice_id, amount, method, note, created_by, kind)
  values (v_structure, p_ticket_id, p_invoice_id, p_amount, p_method,
          nullif(btrim(p_note), ''), auth.uid(), 'encaissement')
  returning * into v_payment;

  insert into public.audit_log (structure_id, user_id, action, ticket_id)
  values (v_structure, auth.uid(), 'payment_create', coalesce(p_ticket_id, p_invoice_id));
  return v_payment;
end;
$$;

revoke all on function public.add_payment(uuid, uuid, integer, text, text) from public, anon;
grant execute on function public.add_payment(uuid, uuid, integer, text, text) to authenticated;
