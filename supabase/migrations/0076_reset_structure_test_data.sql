-- 0076 : réinitialisation des données de test d'une structure.
--
-- Objectif : permettre à une structure qui découvre l'application d'effacer
-- ses tickets/factures d'essai sans perdre ses tarifs (services, soins) ni ses
-- réglages.
--
-- Les tables `tickets`, `invoices`, `invoice_items` et `payments` sont
-- protégées par `app.block_delete()`. On autorise la purge uniquement quand un
-- drapeau de transaction est posé par la fonction ci-dessous (SECURITY DEFINER,
-- réservée à l'admin de la structure). Un client HTTP ne peut pas poser ce
-- drapeau : PostgREST n'expose pas `set_config`.

create or replace function app.block_delete() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if coalesce(current_setting('app.allow_purge', true), '') = 'on' then
    return old;
  end if;
  raise exception 'Suppression interdite sur %', tg_table_name using errcode = '42501';
end $$;

create or replace function public.reset_structure_test_data()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := app.user_role();
  v_structure uuid := app.user_structure_id();
  v_tickets integer := 0;
  v_invoices integer := 0;
  v_payments integer := 0;
begin
  if v_role is null or v_role <> 'structure_admin' or v_structure is null then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;

  perform set_config('app.allow_purge', 'on', true);

  -- Paiements d'abord : ils référencent les tickets et les factures.
  delete from public.payments where structure_id = v_structure;
  get diagnostics v_payments = row_count;

  delete from public.invoices where structure_id = v_structure;
  get diagnostics v_invoices = row_count;

  delete from public.tickets where structure_id = v_structure;
  get diagnostics v_tickets = row_count;

  -- Remise à zéro de la numérotation (reçus et factures repartent à 0001)
  -- et du quota de documents du mois, pour que les essais ne le consomment pas.
  delete from public.ticket_counters where structure_id = v_structure;
  delete from public.invoice_counters where structure_id = v_structure;
  delete from public.document_quota_counters where structure_id = v_structure;

  perform set_config('app.allow_purge', 'off', true);

  insert into public.audit_log (structure_id, user_id, action, details)
  values (
    v_structure,
    auth.uid(),
    'structure_test_data_reset',
    jsonb_build_object(
      'tickets', v_tickets,
      'invoices', v_invoices,
      'payments', v_payments
    )
  );

  return jsonb_build_object(
    'tickets', v_tickets,
    'invoices', v_invoices,
    'payments', v_payments
  );
end $$;

revoke all on function public.reset_structure_test_data() from public, anon;
grant execute on function public.reset_structure_test_data() to authenticated;
