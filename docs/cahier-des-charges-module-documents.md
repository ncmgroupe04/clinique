# Cahier des charges — Module « Documents »

Version 1.0 · Décembre 2026 · Application ticket_ordonnance

## 1. Objectif

Permettre à une clinique d'imprimer, depuis la plateforme, l'ensemble des documents
médico-administratifs usuels, dans deux modes :

- **Mode vierge (papier)** : document prêt à imprimer et à remplir au stylo, avec les
  zones de saisie matérialisées par des lignes pointillées, des cases à cocher et des
  tableaux quadrillés, comme les papiers traditionnels.
- **Mode pré-rempli (numérique)** : le même document, pré-rempli avec les données du
  patient et de la clinique, complété à l'écran puis imprimé et/ou archivé.

La clinique doit pouvoir retrouver un document en quelques secondes, l'imprimer
immédiatement, ou le remplir pour un patient donné.

## 2. Principes directeurs

1. **Ne pas toucher à l'existant.** Les documents déjà gérés par la plateforme
   (ordonnances, examens, factures, tickets) restent tels quels. Le module Documents est
   un module supplémentaire ; il pourra s'appuyer dessus, jamais les remplacer.
2. **Un modèle = deux modes.** Le même modèle produit le document vierge et le document
   pré-rempli. Un champ non renseigné s'imprime en pointillés.
3. **Structures fidèles au standard.** Chaque document reprend la structure réellement
   utilisée par les cliniques sénégalaises (tableaux, lignes, rubriques, mentions
   légales, cachet/signature), vérifiée par recherche documentaire.
4. **Personnalisation contrôlée.** Chaque modèle peut être retravaillé depuis le module
   de configuration d'impression (en-tête, marges, polices, interlignes, lignes
   pointillées, blocs affichés/masqués), avec aperçu et retour au standard.
5. **En-tête global unique.** Logo, nom, spécialités, adresse, téléphones, NINEA/RC,
   agrément sont configurés une seule fois par la clinique et injectés dans tous les
   modèles.
6. **Souveraineté du signataire.** La plateforme ne signe jamais à la place du médecin :
   les zones cachet/signature restent manuelles (impression) ou explicitement validées.

## 3. Catalogue des documents

Chaque document reçoit un code stable. Formats : A4 portrait par défaut, A5 pour les
documents courts, A4 paysage pour les grilles de surveillance.

### 3.1 Accueil, admission, facturation

| Code | Document | Format | Acteur |
|---|---|---|---|
| ADM-01 | Fiche d'admission / ouverture de dossier | A4 | Accueil |
| ADM-02 | Devis d'acte ou d'hospitalisation | A4 | Caisse |
| ADM-03 | Consentement éclairé (acte, hospitalisation, anesthésie) | A4 | Médecin |
| ADM-04 | Bulletin de sortie | A4 | Médecin + caisse |
| ADM-05 | Facture / reçu de paiement | A5 | Caisse |
| ADM-06 | Reçu ticket modérateur IPM / assurance | A5 | Caisse |
| ADM-07 | Attestation de prise en charge (entente préalable IPM) | A4 | Caisse |

### 3.2 Médecin / consultation / hospitalisation

| Code | Document | Format | Acteur |
|---|---|---|---|
| MED-01 | Ordonnance médicale (duplicata IPM/assurance) | A5 | Médecin |
| MED-02 | Fiche d'observation médicale (consultation / entrée) | A4 | Médecin |
| MED-03 | Bulletin de demande d'examens (biologie + imagerie) | A5 | Médecin |
| MED-04 | Compte rendu d'hospitalisation / lettre de sortie | A4 | Médecin |
| MED-05 | Compte rendu opératoire | A4 | Chirurgien |
| MED-06 | Lettre de référence / transfert vers un hôpital | A4 | Médecin |
| MED-07 | Fiche de consultation spécialisée | A4 | Médecin |
| MED-08 | Fiche pré-anesthésique | A4 | Anesthésiste |
| MED-09 | Fiche de surveillance post-anesthésique | A4 | Anesthésiste / IDE |

### 3.3 Soins, hospitalisation, maternité

| Code | Document | Format | Acteur |
|---|---|---|---|
| SOI-01 | Pancarte de surveillance (feuille de température) | A4 paysage | IDE |
| SOI-02 | Fiche de transmissions infirmières | A4 | IDE |
| SOI-03 | Feuille d'administration des médicaments | A4 | IDE |
| SOI-04 | Bilan entrées / sorties (diurèse) | A4 | IDE |
| SOI-05 | Partogramme | A4 | Sage-femme |
| SOI-06 | Fiche de surveillance post-partum | A4 | Sage-femme |
| SOI-07 | Fiche de consultation prénatale (CPN) | A4 | Sage-femme |
| SOI-08 | Certificat d'accouchement / de naissance | A5 | Sage-femme + médecin |

### 3.4 Certificats médicaux légaux

| Code | Document | Format | Acteur |
|---|---|---|---|
| CERT-01 | Certificat d'arrêt de travail | A5 | Médecin |
| CERT-02 | Certificat d'hospitalisation | A5 | Médecin |
| CERT-03 | Certificat médical initial (constatation de blessures) | A5 | Médecin |
| CERT-04 | Certificat de décès | A4 | Médecin |
| CERT-05 | Certificat d'aptitude (visite médicale) | A5 | Médecin |

### 3.5 Laboratoire, imagerie, pharmacie

| Code | Document | Format | Acteur |
|---|---|---|---|
| PAR-01 | Bon de prélèvement / demande d'analyse | A5 | Labo |
| PAR-02 | Compte rendu de résultat biologique | A4 | Labo |
| PAR-03 | Compte rendu d'imagerie | A4 | Radiologue |

Total : 32 modèles.

### 3.6 Priorités d'implémentation

1. **Lot 1** : MED-01 (déjà géré ailleurs : réutiliser), MED-03, CERT-01, CERT-02, ADM-01.
2. **Lot 2** : SOI-01, ADM-04, ADM-05, ADM-06, MED-02, MED-04.
3. **Lot 3** : le reste, par spécialité (maternité, bloc, labo).
4. **Lot 4** : personnalisation avancée des modèles, archivage et audit.

## 4. Structure d'un modèle

Un modèle est une donnée, pas du code :

- **Métadonnées** : code, titre, catégorie, format (A4/A5/paysage), rôles autorisés,
  version, statut (standard / personnalisé), mots-clés de recherche.
- **Schéma de champs** : liste ordonnée de blocs. Types de champs : en-tête clinique,
  identité patient, médecin, date, texte court, texte libre (nombre de lignes et
  interligne configurables), case à cocher, case à cocher multiple, tableau (colonnes,
  lignes fixes ou répétables), zone tableau quadrillé (pancarte), signature/cachet,
  mention légale.
- **Mise en page** : marges, taille de police, afficher/masquer chaque bloc, nombre de
  lignes pointillées des zones libres, option duplicata.
- **Rendu** : HTML/CSS imprimable, généré à partir du schéma (pas un template par
  document codé à la main).

### 4.1 En-tête clinique global

Injecté automatiquement : logo, nom, spécialités, adresse, téléphones, e-mail,
NINEA/RC, agrément ministériel, pied de page. Configuré une seule fois.

### 4.2 Pré-remplissage

- Depuis le dossier patient : nom, prénoms, âge/date de naissance, sexe, téléphone,
  adresse, n° dossier, prise en charge (comptant/IPM/assurance/imputation), matricule.
- Depuis le contexte : date, ville, médecin connecté (nom, spécialité, n° ordre),
  service, lit, diagnostic.
- Tout champ pré-rempli reste modifiable avant impression.

### 4.3 Mode vierge

Pour chaque champ variable : ligne pointillée de longueur adaptée (ou cases `[ ]` pour
les choix, ou grille vide pour les tableaux). Les mentions fixes (titres, rubriques,
mentions légales, en-tête) restent imprimées.

## 5. Module de configuration d'impression

Depuis le module existant de configuration d'impression, pour chaque modèle :

- prévisualiser le document vierge et pré-rempli ;
- éditer la mise en page (marges, police, interligne, pointillés, blocs) ;
- choisir les mentions obligatoires à verrouiller (non masquables : en-tête, cachet,
  signature, mentions légales) ;
- réinitialiser au standard.

## 6. Exigences d'impression

- Formats A4, A5 et A4 paysage, marges sûres pour imprimantes de bureau.
- Impression directe via l'agent d'impression local existant, avec repli sur
  l'impression navigateur.
- Duplicata IPM/assurance : deux exemplaires (original + copie) sur une même feuille
  A4 paysage pour les documents courts, ou deux pages.
- Zones papier : pointillés discrets, interligne ≥ 8 mm, cases à cocher imprimées.
- Noir et blanc par défaut, lisible après photocopie.

## 7. Ergonomie

- Barre de recherche instantanée (nom, code, mot-clé).
- Filtres par onglets : Tous | Accueil & Caisse | Consultation & Médecin | Soins &
  Maternité | Certificats | Laboratoire.
- Deux actions par carte : **Imprimer vierge** (secondaire) et **Remplir & générer**
  (primaire).
- Favoris et documents récents par utilisateur.

## 8. Sécurité, confidentialité, audit

- Documents contenant des données de santé : accès selon les rôles de la clinique.
- Journal d'audit : qui a généré/imprimé quel document, quand, pour quel patient.
- Archivage optionnel du PDF dans le dossier patient (stockage privé, URL signées).
- Numérotation séquentielle pour les documents qui l'exigent (ordonnances,
  certificats).
- Aucune signature automatique.

## 9. Critères d'acceptation

- Un secrétaire trouve un document en moins de 5 secondes.
- Chaque document s'imprime vierge, propre, remplissable au stylo.
- Le même document se pré-remplit depuis un dossier patient et reste modifiable.
- Un modèle personnalisé peut être réinitialisé au standard.
- Rien de l'existant n'est cassé : les modules ordonnances, examens, factures et
  tickets continuent de fonctionner à l'identique.
- L'impression fonctionne avec l'imprimante locale via l'agent existant.

## 10. Hors périmètre (v1)

- Remplissage des documents directement par le patient.
- Signature électronique certifiée.
- Interopérabilité avec le dossier patient national ou l'IPM.
- Application mobile dédiée.

---

## Annexe A — Structures détaillées des documents prioritaires (Lot 1)

### A.1 MED-03 · Bulletin de demande d'examens (A5)

Sections : en-tête clinique ; identification médecin prescripteur (nom, spécialité,
n° ordre) ; date et ville ; identité patient (nom, âge, sexe, poids si enfant) ;
renseignements cliniques (2 lignes) ; tableau à cocher des examens (biologie :
NFS, glycémie, créatinine, transaminases, goutte épaisse / TDR palu, groupe sanguin,
urine, sérologies… ; imagerie : échographie, radio, scanner) ; zone libre « autres
examens » ; signature/cachet.

### A.2 CERT-01 · Certificat d'arrêt de travail (A5)

Texte fixe : « Je soussigné, Docteur [nom], certifie avoir examiné ce jour
M./Mme [nom prénoms], âgé(e) de [âge] ans, et déclare que son état de santé
nécessite un arrêt de travail de [X] jours à compter du [date], sauf complications. »
Champs variables ; date, cachet et signature ; mention « à remettre à l'intéressé ».

### A.3 CERT-02 · Certificat d'hospitalisation (A5)

Texte fixe attestant l'hospitalisation du [date] au [date] (ou en cours), service,
médecin ; « fait pour servir et valoir ce que de droit » ; date, cachet, signature.

### A.4 ADM-01 · Fiche d'admission (A4)

Sections : en-tête clinique ; n° dossier ; identité complète (nom, prénoms, date et
lieu de naissance, sexe, profession, N° CNI/passeport, téléphone, adresse) ; personne
à prévenir (nom, lien, téléphone) ; mode de prise en charge (comptant, IPM, assurance,
imputation) + matricule ; date/heure d'entrée ; service d'affectation ; motif
d'admission (3 lignes) ; antécédents (2 lignes) ; allergies ; consentement de
traitement ; signatures (patient/accueil).

### A.5 MED-01 · Ordonnance médicale + duplicata IPM (A5)

Déjà présent dans la plateforme : le module Documents ne le recrée pas. Il réutilise
l'existant et ajoute seulement l'option d'impression du duplicata.

---

## Annexe B — Architecture technique retenue (v1)

### B.1 Principe

Le catalogue des modèles est une **donnée du code** (`src/lib/documents/catalog/`),
pas une table de base : chaque document est décrit par un schéma de blocs et de
champs. Un seul composant de rendu (`src/components/documents/document-paper.tsx`)
produit à la fois le document vierge et le document rempli : un champ sans valeur
s'imprime en pointillés, un champ rempli imprime sa valeur. Aucun template n'est codé
à la main par document.

### B.2 Fichiers

- `src/lib/documents/types.ts` : types des modèles, blocs, champs, mise en page.
- `src/lib/documents/catalog/` : catalogue par pôle (admission, médical, soins,
  certificats, paramédical) + `index.ts` (recherche, filtres par rôle).
- `src/lib/documents/layout.ts` : valeurs par défaut et bornage de la
  personnalisation.
- `src/lib/documents/prefill.ts` : pré-remplissage (patient, date, ville, médecin).
- `src/lib/validations/documents.ts` : schémas zod (code, layout, valeurs).
- `src/app/actions/documents.ts` : actions serveur (enregistrer/réinitialiser un
  layout, journaliser une génération).
- `src/components/documents/document-paper.tsx` : rendu papier + styles
  d'impression (`@page` A4/A5/paysage, masquage de l'interface).
- `src/app/(app)/documents/` : liste (recherche, onglets par pôle, cartes) et page
  `[code]` (saisie + aperçu + impression).
- `src/app/(app)/impression/documents/` : personnalisation des modèles depuis la
  configuration d'impression (marges, taille de texte, interligne des pointillés,
  logo, bloc patient, duplicata, blocs facultatifs, réinitialisation au standard).

### B.3 Base de données (migration `0087_documents_module.sql`)

- `document_template_overrides` : layout personnalisé par structure et par code.
  Lecture RLS par structure ; écriture via le client de service depuis l'action
  réservée à `structure_admin`.
- `document_generations` : journal (code, numéro, patient, payload, auteur, date).
  Insertion uniquement via la RPC `create_document_generation` ; lecture réservée
  à `structure_admin` ; suppression bloquée.
- `document_counters` : numérotation séquentielle atomique par structure, document
  et année (`next_document_number`).
- RPC `SECURITY DEFINER` : contrôle du rôle (`structure_admin`, `docteur`,
  `cashier`), de l'abonnement actif, du format du code, de la taille du payload et
  de l'appartenance du patient à la structure ; journalisation dans `audit_log`.

### B.4 Permissions

- Rôles autorisés par document, définis dans le catalogue (`roles`) et contrôlés
  à la page, à l'action et par la RLS.
- Les documents existants (ordonnance, examen, facture, ticket) ne sont pas
  modifiés : le module est indépendant.

### B.5 Tests

`tests/documents.test.ts` : unicité et format des codes, complétude des modèles,
unicité des clés de champs, recherche insensible à la casse, filtrage par rôle,
bornage du layout, pré-remplissage et formatage de date.
