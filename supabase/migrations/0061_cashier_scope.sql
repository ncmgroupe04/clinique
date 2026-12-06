-- 0061 : un caissier n'annule que ses propres tickets, factures et dépenses.
-- L'administrateur de structure conserve le droit d'annuler n'importe quel
-- document de sa structure. La règle est appliquée dans la base (pas seulement
-- dans l'interface) pour être impossible à contourner.

create or replace function app.cancel_ticket(p_ticket_id uuid, p_reason text)
returns public.tickets
language plpgsql security definer set search_path = ''
as $$
declare
  v_role text := app.user_role();
  v_structure uuid := app.user_structure_id();
  v_ticket public.tickets;
begin
  if v_role is null or v_role not in ('structure_admin', 'cashier') or v_structure is null then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then
    raise exception 'Motif requis' using errcode = '22023';
  end if;
  select * into v_ticket from public.tickets
   where id = p_ticket_id and structure_id = v_structure for update;
  if not found then
    raise exception 'Ticket introuvable' using errcode = '22023';
  end if;
  -- Un caissier ne gère que les tickets du jour (mêmes règles que sa visibilité).
  if v_role = 'cashier'
     and (v_ticket.created_at at time zone 'UTC')::date <> (now() at time zone 'UTC')::date then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  -- Et uniquement ceux qu'il a lui-même créés.
  if v_role = 'cashier' and v_ticket.created_by <> auth.uid() then
    raise exception 'Annulation réservée à l''auteur du ticket' using errcode = '42501';
  end if;
  if v_ticket.status = 'annule' then
    raise exception 'Ticket déjà annulé' using errcode = '22023';
  end if;
  update public.tickets set status = 'annule', cancel_reason = btrim(p_reason)
   where id = p_ticket_id returning * into v_ticket;
  insert into public.audit_log (structure_id, user_id, action, ticket_id)
  values (v_structure, auth.uid(), 'ticket_cancel', p_ticket_id);
  return v_ticket;
end $$;

create or replace function app.cancel_invoice(p_invoice_id uuid, p_reason text)
returns public.invoices
language plpgsql security definer set search_path = ''
as $$
declare
  v_role text := app.user_role();
  v_structure uuid := app.user_structure_id();
  v_invoice public.invoices;
begin
  if v_role is null or v_role not in ('structure_admin', 'cashier') or v_structure is null then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then
    raise exception 'Motif requis' using errcode = '22023';
  end if;
  select * into v_invoice from public.invoices
   where id = p_invoice_id and structure_id = v_structure for update;
  if not found then
    raise exception 'Facture introuvable' using errcode = '22023';
  end if;
  if v_role = 'cashier' and v_invoice.created_by <> auth.uid() then
    raise exception 'Annulation réservée à l''auteur de la facture' using errcode = '42501';
  end if;
  if v_invoice.status = 'annule' then
    raise exception 'Facture déjà annulée' using errcode = '22023';
  end if;
  update public.invoices set status = 'annule', cancel_reason = btrim(p_reason)
   where id = p_invoice_id returning * into v_invoice;
  insert into public.audit_log (structure_id, user_id, action, ticket_id)
  values (v_structure, auth.uid(), 'invoice_cancel', p_invoice_id);
  return v_invoice;
end $$;

-- Dépenses : annulation (et rétablissement) réservés à l'auteur pour un
-- caissier ; l'administrateur de structure garde le contrôle total.
drop policy if exists depenses_update on public.depenses;
create policy depenses_update on public.depenses for update to authenticated
  using (
    structure_id = app.user_structure_id()
    and app.user_role() in ('structure_admin', 'cashier')
    and (app.user_role() = 'structure_admin' or created_by = (select auth.uid()))
  )
  with check (
    structure_id = app.user_structure_id()
    and app.user_role() in ('structure_admin', 'cashier')
    and (app.user_role() = 'structure_admin' or created_by = (select auth.uid()))
  );
