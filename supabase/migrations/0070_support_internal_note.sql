-- 0070 : `internal_note` réservé aux Super Admins ; notes non visibles aux structures.

drop policy if exists support_messages_select on public.support_messages;
create policy support_messages_select on public.support_messages for select to authenticated
  using (
    exists (
      select 1 from public.support_tickets t
      where t.id = ticket_id
        and (
          app.user_role() = 'platform_admin'
          or (
            kind = 'reply'
            and t.structure_id = app.user_structure_id()
            and app.user_role() = 'structure_admin'
          )
        )
    )
  );

drop policy if exists support_messages_insert on public.support_messages;
create policy support_messages_insert on public.support_messages for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and kind in ('reply', 'internal_note')
    and (kind = 'reply' or app.user_role() = 'platform_admin')
    and exists (
      select 1 from public.support_tickets t
      where t.id = ticket_id
        and (
          app.user_role() = 'platform_admin'
          or (t.structure_id = app.user_structure_id() and app.user_role() = 'structure_admin')
        )
    )
  );
