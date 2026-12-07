# Sauvegardes, restauration et continuité

Ce runbook ne prouve pas qu'une sauvegarde existe ou peut être restaurée. Toute mise en ligne sensible exige un **test de restauration réel**.

## Objectifs
- **RPO** : perte de données maximale acceptée, ex. 24 h sauvegardes + point-in-time recovery si disponible.
- **RTO** : interruption maximale acceptée, ex. 4 h.

## Sauvegardes
1. Activer les sauvegardes automatiques Supabase + point-in-time recovery si disponible.
2. Vérifier les sauvegardes uploads / stockage si utilisé.
3. Exporter périodiquement les données critiques + schéma (`supabase db dump`, `supabase db pull`) hors site.
4. Chiffrer les sauvegardes ; accès restreint ; copie hors site ; copie immuable (3-2-1).
5. Enregistrer chaque test dans `public.system_backups` avec `kind`, `status`, `checksum`, `location`, `details`.

## Test restauration
1. Créer un projet **non-production**.
2. Appliquer le schéma + migrations.
3. Restaurer une sauvegarde récente.
4. Compter les lignes critiques (`structures`, `profiles`, `tickets`, `invoices`, `invoice_items`, `prescriptions`).
5. Contrôler intégrité RLS, triggers, séquences, `audit_log`, uploads.
6. Tester connexion, facture, paiement test, impression, support.
7. Remplir `system_backups` `kind='restore_test'`, `status='ok'` uniquement après preuves.
8. Répéter régulièrement et après migration sensible.

## Incident
- Déclarer l'incident, protéger les données, révoquer les clés si compromission.
- Prévenir utilisateurs ; notifier autorités / personnes si requis (ex. CNIL sous 72 h pour données personnelles UE).
- Restaurer sur non-production, valider, basculer.
- Conserver les logs immuables ; noter actions ; renseigner RPO/RTO réels.
- Corriger cause racine + ajouter test.

## Limites
Aucune sauvegarde ne remplace moins de privilèges, RLS, audit immuable, chiffrement, tests de restauration.
