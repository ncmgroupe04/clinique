-- 0065 : identité e-mail unique par structure.
-- Un e-mail ne peut servir qu'à une seule structure : la base rejette toute
-- nouvelle inscription avec une adresse déjà enregistrée (aucun doublon).

alter table public.structures add column if not exists contact_email text;

-- Reprise des structures existantes : e-mail du compte structure_admin le
-- plus ancien, pour que la règle couvre aussi les comptes déjà créés.
update public.structures s
   set contact_email = lower(u.email)
  from (
    select distinct on (p.structure_id) p.structure_id, p.id
      from public.profiles p
     where p.role = 'structure_admin'
       and p.structure_id is not null
     order by p.structure_id, p.created_at, p.id
  ) owner
  join auth.users u on u.id = owner.id
 where s.id = owner.structure_id
   and s.contact_email is null
   and u.email is not null;

create unique index if not exists structures_contact_email_unique
  on public.structures (lower(contact_email))
  where contact_email is not null;

comment on column public.structures.contact_email is
  'E-mail du compte propriétaire ; unique (insensible à la casse) pour empêcher les inscriptions en double.';
