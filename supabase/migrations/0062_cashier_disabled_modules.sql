-- 0062 : désactiver Patients, Agenda, Assistance pour les caissiers.
-- Code conservé ; réactivation possible en restaurant les rôles dans les policies.
-- Tarifs volontairement inchangés pour l'instant. Abonnement reste contrôlé applicativement.

drop policy if exists patients_select on public.patients;
create policy patients_select on public.patients for select to authenticated
  using (
    structure_id = app.user_structure_id()
    and app.user_role() in ('structure_admin', 'docteur')
  );

drop policy if exists patients_insert on public.patients;
create policy patients_insert on public.patients for insert to authenticated
  with check (
    structure_id = app.user_structure_id()
    and app.user_role() in ('structure_admin', 'docteur')
  );

drop policy if exists appointments_select on public.appointments;
create policy appointments_select on public.appointments for select to authenticated
  using (
    structure_id = app.user_structure_id()
    and app.user_role() in ('structure_admin', 'docteur')
  );

drop policy if exists appointments_insert on public.appointments;
create policy appointments_insert on public.appointments for insert to authenticated
  with check (
    structure_id = app.user_structure_id()
    and app.user_role() in ('structure_admin', 'docteur')
  );

drop policy if exists appointments_update on public.appointments;
create policy appointments_update on public.appointments for update to authenticated
  using (
    structure_id = app.user_structure_id()
    and app.user_role() in ('structure_admin', 'docteur')
  )
  with check (
    structure_id = app.user_structure_id()
    and app.user_role() in ('structure_admin', 'docteur')
  );

drop policy if exists support_tickets_select on public.support_tickets;
create policy support_tickets_select on public.support_tickets for select to authenticated
  using (
    app.user_role() = 'platform_admin'
    or (structure_id = app.user_structure_id() and app.user_role() = 'structure_admin')
  );

drop policy if exists support_tickets_insert on public.support_tickets;
create policy support_tickets_insert on public.support_tickets for insert to authenticated
  with check (
    structure_id = app.user_structure_id()
    and app.user_role() = 'structure_admin'
    and created_by = (select auth.uid())
  );

drop policy if exists support_messages_select on public.support_messages;
create policy support_messages_select on public.support_messages for select to authenticated
  using (
    exists (
      select 1 from public.support_tickets t
      where t.id = ticket_id
        and (
          app.user_role() = 'platform_admin'
          or (t.structure_id = app.user_structure_id() and app.user_role() = 'structure_admin')
        )
    )
  );

drop policy if exists support_messages_insert on public.support_messages;
create policy support_messages_insert on public.support_messages for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1 from public.support_tickets t
      where t.id = ticket_id
        and (
          app.user_role() = 'platform_admin'
          or (t.structure_id = app.user_structure_id() and app.user_role() = 'structure_admin')
        )
    )
  );
