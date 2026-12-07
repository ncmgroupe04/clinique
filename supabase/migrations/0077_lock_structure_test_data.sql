-- 0077 : verrouillage définitif de la réinitialisation des données de test.
--
-- Après essais, l'admin de structure peut verrouiller la remise à zéro. Une
-- fois verrouillée, la fonction `reset_structure_test_data` refuse de s'exécuter
-- et l'interface masque le bouton. Le verrou est volontairement non réversible
-- depuis l'application (intervention plateforme en base si nécessaire).

alter table public.structures
  add column if not exists test_data_locked_at timestamptz;

create or replace function public.reset_structure_test_data()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := app.user_role();
  v_structure uuid := app.user_structure_id();
  v_locked timestamptz;
  v_tickets integer := 0;
  v_invoices integer := 0;
  v_payments integer := 0;
begin
  if v_role is null or v_role <> 'structure_admin' or v_structure is null then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;

  select test_data_locked_at into v_locked
    from public.structures where id = v_structure;
  if v_locked is not null then
    raise exception 'Réinitialisation verrouillée pour cette structure.' using errcode = '42501';
  end if;

  perform set_config('app.allow_purge', 'on', true);

  delete from public.payments where structure_id = v_structure;
  get diagnostics v_payments = row_count;

  delete from public.invoices where structure_id = v_structure;
  get diagnostics v_invoices = row_count;

  delete from public.tickets where structure_id = v_structure;
  get diagnostics v_tickets = row_count;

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

create or replace function public.lock_structure_test_data()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := app.user_role();
  v_structure uuid := app.user_structure_id();
  v_locked timestamptz;
begin
  if v_role is null or v_role <> 'structure_admin' or v_structure is null then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;

  update public.structures
     set test_data_locked_at = coalesce(test_data_locked_at, now())
   where id = v_structure
   returning test_data_locked_at into v_locked;

  insert into public.audit_log (structure_id, user_id, action, details)
  values (
    v_structure,
    auth.uid(),
    'structure_test_data_locked',
    jsonb_build_object('locked_at', v_locked)
  );

  return jsonb_build_object('locked_at', v_locked);
end $$;

revoke all on function public.reset_structure_test_data() from public, anon;
grant execute on function public.reset_structure_test_data() to authenticated;

revoke all on function public.lock_structure_test_data() from public, anon;
grant execute on function public.lock_structure_test_data() to authenticated;
