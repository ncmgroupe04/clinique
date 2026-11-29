-- 0060 : fiabiliser les notifications de la plateforme.
--  - la règle « inscription à valider » doit exclure les structures suspendues
--    (même règle que l'onglet En attente de la page Inscriptions) ;
--  - une même alerte ne doit être insérée qu'une fois par utilisateur, même si
--    plusieurs rendus du layout s'exécutent en parallèle.

-- Suppression des doublons historiques (même titre et même texte pour le même
-- utilisateur).
delete from public.notifications a
using public.notifications b
where a.id > b.id
  and a.user_id = b.user_id
  and a.title = b.title
  and a.body = b.body;

-- Fausses alertes déjà générées pour la structure suspendue.
delete from public.notifications
where title like '%inscription(s) à valider';

create unique index if not exists notifications_user_title_body_uniq
  on public.notifications (user_id, title, body);
