# Sécurité, rétention et réponse à incident

Ce document complète `README.md` et le référentiel `~/.claude/regle_de_securite.md`.

## Rétention des données

| Donnée | Durée | Action |
|---|---|---|
| `login_attempts` | 90 jours | Purge automatique par `app.run_data_retention()` |
| `notifications` | 180 jours | Purge automatique par la même fonction |
| `audit_log` | Durée de prescription comptable / contentieuse | Immuable (aucune mise à jour ni suppression possible) |
| `tickets`, `invoices`, `prescriptions`, `patients` | 10 ans (obligation comptable et médicale) | Anonymisation manuelle des noms après la durée, puis suppression contrôlée |

### Mise en œuvre de la purge

La fonction `app.run_data_retention()` est exécutable uniquement par `service_role`.
La programmer dans le projet Supabase hébergé (Dashboard → Cron, ou `pg_cron`) :

```sql
select cron.schedule(
  'retention-journaux',
  '0 3 * * 0',
  $$select app.run_data_retention();$$
);
```

Vérifier ensuite que `pg_cron` est bien activé et que le job s'exécute. Ne jamais
donner d'accès direct à cette fonction aux utilisateurs authentifiés.

## Sauvegardes et continuité

- Supabase hébergé : confirmer le plan de sauvegarde (quotidienne + PITR si disponible).
- Règle 3-2-1 : 3 copies, 2 supports, 1 hors site ; au moins une copie immuable.
- Chiffrement des sauvegardes et accès restreint.
- Tester une **restauration complète** au moins une fois par trimestre dans un
  projet Supabase de recette distinct (jamais en production).
- Définir et documenter RPO (perte maximale acceptable) et RTO (interruption maximale).
- Vérifier que les environnements dev / recette / prod utilisent des bases et des clés
  différentes ; aucune donnée réelle de patient en recette sans anonymisation.

## Réponse à incident

1. **Détection** : surveiller les pics de connexions échouées, les erreurs 500, les
   dépassements de quota, les coûts API inhabituels et les accès refusés.
2. **Containment** : révoquer immédiatement les clés concernées (Supabase service_role,
   variables Vercel), désactiver les comptes compromis via `profiles.active = false`,
   suspendre la structure concernée.
3. **Évaluation** : identifier les tables et les structures touchées ; ne jamais
   journaliser ni transmettre de données de patient pendant l'analyse.
4. **Notification** : en cas de fuite de données personnelles, prévenir la CNIL
   **sous 72 heures** et informer les structures / patients concernés.
5. **Restauration** : restaurer depuis une sauvegarde chiffrée non modifiée, puis
   vérifier l'intégrité des tickets, factures et numéros de reçus.
6. **Post-mortem** : documenter la cause, les mesures correctives et les tests ajoutés.

Contacts à renseigner par l'exploitant : DPO / responsable de traitement, hébergeur,
CNIL (https://www.cnil.fr), prestataire de paiement Wave.

## Vérifications à faire dans les tableaux de bord (hors dépôt)

- **Vercel** : `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL` (production et preview),
  protection de branche, restrictions d'accès aux variables.
- **Supabase** : MFA obligatoire pour les admins, CIDR autorisés, GraphQL public désactivé
  si inutile, fréquence maximale d'e-mails > 1 s, URL de redirection, SMTP avec
  SPF / DKIM / DMARC configurés sur le domaine d'envoi.
- Confirmer qu'aucun secret de démonstration (`iss=supabase-demo`) n'est utilisé en production.

## Limites

Un audit IA statique ne remplace pas un pentest humain. Avant tout lancement public :
pentest ciblé (isolation multi-tenant/RLS, autorisations, uploads, flux Wave) et/ou
programme de bug bounty.
