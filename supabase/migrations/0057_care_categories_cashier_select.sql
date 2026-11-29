-- 0057 : le caissier doit pouvoir lire les catégories de soins de sa structure
-- pour préparer une facture. La policy de 0035 les réservait aux admins, ce qui
-- vidait la liste des catégories dans le formulaire de facture côté caissier.

drop policy if exists care_categories_select on public.care_categories;
create policy care_categories_select on public.care_categories for select to authenticated
  using (
    structure_id = app.user_structure_id()
    and app.user_role() in ('structure_admin', 'platform_admin', 'cashier')
  );
