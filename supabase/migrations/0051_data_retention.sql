-- 0051 : fonction de rétention des journaux techniques.
-- Les données métier (tickets, factures, ordonnances, patients) et le journal
-- d'audit sont des pièces immuables : ils sont conservés selon les obligations
-- comptables et de santé publique, puis anonymisés à la main (voir SECURITE.md).
-- Seuls les journaux techniques sont purgés automatiquement.

create or replace function app.run_data_retention() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.login_attempts where created_at < now() - interval '90 days';
  delete from public.notifications where created_at < now() - interval '180 days';
end;
$$;

revoke all on function app.run_data_retention() from public, anon, authenticated;
grant execute on function app.run_data_retention() to service_role;
