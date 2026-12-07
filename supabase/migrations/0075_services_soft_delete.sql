-- 0075 : suppression logique des services déjà utilisés par des tickets.
--
-- `tickets.service_id` est une clé étrangère obligatoire : un service utilisé
-- ne peut pas être supprimé physiquement sans casser l'historique. On ajoute
-- donc `deleted_at` : le service disparaît des écrans de gestion et de création
-- de ticket, tout en restant lisible pour les tickets existants.

alter table public.services
  add column if not exists deleted_at timestamptz;

create index if not exists services_structure_live_idx
  on public.services (structure_id, created_at)
  where deleted_at is null;
