-- 0078 : déverrouillage de la réinitialisation des données de test.
--
-- Le verrou reste une protection contre un effacement accidentel, mais l'admin
-- de structure peut le lever depuis l'application. Chaque levée est auditée.

create or replace function public.unlock_structure_test_data()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := app.user_role();
  v_structure uuid := app.user_structure_id();
begin
  if v_role is null or v_role <> 'structure_admin' or v_structure is null then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;

  update public.structures
     set test_data_locked_at = null
   where id = v_structure;

  insert into public.audit_log (structure_id, user_id, action, details)
  values (
    v_structure,
    auth.uid(),
    'structure_test_data_unlocked',
    '{}'::jsonb
  );

  return jsonb_build_object('unlocked', true);
end $$;

revoke all on function public.unlock_structure_test_data() from public, anon;
grant execute on function public.unlock_structure_test_data() to authenticated;
