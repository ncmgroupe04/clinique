-- 0084 : accès du caissier aux données cliniques, décidé par l'admin.
--
-- Par défaut (échec fermé), les examens et carnets patients restent réservés
-- aux rôles soignants. Le propriétaire de la structure peut ouvrir la lecture
-- aux caissiers depuis Réglages ; l'écriture reste impossible pour eux.

alter table public.structures
  add column if not exists cashier_clinical_access boolean not null default false;

-- Helper SECURITY DEFINER : la policy peut le lire sans dépendre de la RLS
-- de structures. Renvoie false si la structure ou le réglage est introuvable.
create or replace function app.cashier_clinical_access() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select s.cashier_clinical_access
       from public.structures s
      where s.id = app.user_structure_id()),
    false
  )
$$;
revoke all on function app.cashier_clinical_access() from public, anon;
grant execute on function app.cashier_clinical_access() to authenticated;

-- Examens : les soignants de la structure ; le caissier seulement si l'admin
-- l'a autorisé.
drop policy if exists exam_requests_select on public.exam_requests;
create policy exam_requests_select on public.exam_requests for select to authenticated
  using (
    structure_id = app.user_structure_id()
    and (
      app.user_role() in ('structure_admin', 'docteur')
      or app.cashier_clinical_access()
    )
  );

drop policy if exists exam_request_items_select on public.exam_request_items;
create policy exam_request_items_select on public.exam_request_items for select to authenticated
  using (
    exists (
      select 1 from public.exam_requests r
      where r.id = exam_request_id
        and r.structure_id = app.user_structure_id()
        and (
          app.user_role() in ('structure_admin', 'docteur')
          or app.cashier_clinical_access()
        )
    )
  );

-- Carnets patients : même règle.
drop policy if exists patient_carnets_select on public.patient_carnets;
create policy patient_carnets_select on public.patient_carnets for select to authenticated
  using (
    structure_id = app.user_structure_id()
    and (
      app.user_role() in ('structure_admin', 'docteur')
      or app.cashier_clinical_access()
    )
  );
