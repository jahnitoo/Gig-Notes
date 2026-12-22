# Gig Notes : notes pour Claude

Interface web perso, pensée pour le téléphone : une bibliothèque de morceaux (titre, artiste, accords par section, commentaires, notes, paroles), à lire en répétition et sur scène. Environ 15 morceaux attendus, sans limite fixée.

Chrome sur Samsung Galaxy A36 (Android), portrait 412 × 780. 100 % client, pas de compte, pas de serveur, pas d'analytics, UI en français (vouvoiement), pas d'emoji, pas de tiret cadratin.

Appli sœur la plus proche (lecture seule, jamais modifiée d'ici) : Key Shift (https://github.com/jahnitoo/Key-Shift). Référence du look and feel : Holy Pitch! (https://github.com/jahnitoo/octavia).

## Expérience partagée
Mes applications partagent un document d'expérience commun : « XP pour création d'application digitale », https://claude.ai/artifact/SDq6oKBZjYrccqHAzviH3i . C'est un document Claude Docs : le lire et le modifier avec les outils Claude Docs (`read` / `update`), jamais par un téléchargement web ni WebFetch.
- **Début de chaque session** : lire ce document EN ENTIER, en particulier son « Mode d'emploi », avant de proposer quoi que ce soit.
- **Fin de chaque livraison, ou quand l'utilisateur dit « capitalise »** : y ajouter ce qui a été appris, en suivant son Mode d'emploi :
  - ajouter sans rien effacer ni réécrire (une information devenue fausse se corrige par une ligne datée qui la remplace) ;
  - dans la bonne section, préfixé par [Gig Notes] ;
  - seulement ce qui servira à une autre app : une décision, un pattern réutilisable, un piège (problème, cause, solution), un chiffre mesuré. Pas de récit de session ;
  - mettre à jour la fiche de l'app dans « Portefeuille » (statut, version, adresse) et ajouter une ligne en haut du « Journal des contributions ».
- **Relire le document juste avant d'écrire** : une autre session a pu le modifier.
- **Aucun secret dans le document** : ni mot de passe, ni clé d'API, ni jeton.
- Si les outils Claude Docs ne sont pas disponibles dans la session : le dire à l'utilisateur et lui donner le texte à ajouter, section par section, prêt à coller.
- Dernière capitalisation : 22/12/2026, v0.4.0 incluse.

## Stack
- Vite 5 + React 18 + TypeScript strict, versions exactes. Un seul `index.html` (`vite-plugin-singlefile`), polices comprises (`@fontsource-variable`, sous-ensemble latin).
- Hors ligne : `public/sw.js`, réseau d'abord, copie locale si le réseau est absent ou dépasse 2,5 s. Pas de numéro de version à changer à chaque livraison. Installable (`public/manifest.webmanifest`), icônes fabriquées par `scripts/build-icons.cjs`.
- Vitest (`tests/*.test.ts`, logique pure), Playwright Chromium headless (`tests/e2e/e2e.cjs`, `npm run build && npm run e2e`, environ 10 s).
- Prod : GitHub Pages via `.github/workflows/pages.yml`, `base: "./"`. URL : https://jahnitoo.github.io/Gig-Notes/

## Architecture
- `src/lib/chords.ts` (pur) : accord `{ root, quality, bass }`, mesure = 1 ou 2 accords, curseur de saisie (`putChord`, `removeChord`, `nextBar`). Une mesure n'existe jamais vide : elle est créée au premier accord choisi.
- `src/lib/library.ts` : modèle, lecture vérifiée et bornée, duplication, déplacement, export, plan d'import (`planImport`, `applyImport`), reprise d'accords (`sectionToReuse`), empreinte de sauvegarde.
- `src/lib/transpose.ts` : tonalité estimée, orthographe selon l'armure (repris de Key Shift), transposition d'affichage, décalage mémorisé par morceau.
- `src/App.tsx` : bibliothèque (écrite à chaque changement), navigation, menu. L'écran courant vit dans `history.state` : retour Android et rechargement marchent sans code de plus.
- `src/components/` : `SongView` (lecture, aucun champ), `SongEdit`, `BarGrid`, `ChordSheet` (clavier d'accords), `Organizer` (liste + barre d'actions fixe, pour les morceaux et les sections), `BackupPanel`, `AutoText`, `ShiftPanel` et `SafeSlider` (repris de Key Shift).
- Clés localStorage : `gignotes.library.v1`, `gignotes.library.illisible` (contenu illisible mis de côté), `gignotes.backup.v1` (date et empreinte du dernier export), `gignotes.prefs.v1`, `gignotes.shifts.v1` (décalage en demi-tons par morceau).
- Format d'export : `{ app: "gig-notes", version: 1, exported, songs }`. Changer le modèle = garder la lecture des anciens fichiers et monter `FILE_VERSION` si une ancienne appli ne sait plus les lire.

## Choix produit (v0.4.0)
Décidés par l'utilisateur :
- Lecture et édition séparées. Libellés choisis par l'utilisateur : « Menu » (icône burger), « Modifier la grille », « Retour », « Modifier l'ordre ».
- « Ajouter une section » doit sauter aux yeux : bloc à bordure ambre sous les sections. Pas de bouton « + Section » dans la barre du haut (essayé en v0.3.0, refusé).
- Chaque section se supprime depuis sa carte en édition (confirmation si elle n'est pas vide).
- Accords en saisie structurée, deux accords possibles dans une même mesure.
- Paroles : un seul bloc par morceau, collé en entier, replié ; un bouton l'ouvre.
- Hors ligne et installation sur l'écran d'accueil.
- Enregistrement automatique, export et réimport de toute la bibliothèque.
- Import : jamais de remplacement global (option « Remplacer » retirée en v0.2.0). Un morceau déjà présent en version différente demande un choix : « La mienne », « Du fichier », « Les deux ». Nouveaux et identiques passent sans question.
- Ajouter une section d'un nom déjà utilisé reprend ses accords (copie, sans lien ensuite), avec « Garder » ou « Vider » ; modifier vaut validation.
- Tonalité : en lecture, sous l'artiste, le bloc de Key Shift (flèches, curseur, −12 à +12) avec « Original » sur la ligne du curseur.

Choisis par Claude, à confirmer à l'usage :
- 15 types d'accords, basse (C/G), N.C. ; répétitions ×1 à ×16 par section.
- Import, choix présélectionné : la version la plus récente pour une même fiche (même identifiant) ; « Les deux » pour un homonyme (même titre, même artiste ou artiste absent d'un côté, sans casse ni accents). La copie importée porte « (importé) ».
- Import tout ou rien : si le stockage refuse l'écriture, rien ne change à l'écran non plus.
- Reprise d'accords : la dernière section du même nom qui a des accords, numéro ignoré (« Verse 2 » reprend « Verse »). Ni le commentaire ni les répétitions ne sont repris.
- La transposition ne change que l'affichage : grille enregistrée intacte, édition toujours dans la tonalité d'origine (une ligne le rappelle). Décalage gardé par morceau sur l'appareil, hors bibliothèque : ni export, ni conflit à l'import, ni changement de format. Commentaires et notes non transposés.
- Un nouveau morceau quitté sans rien saisir est retiré.
- Nouveau morceau placé en haut de la liste.

Pistes NON décidées, à ne pas coder sans accord : enregistrer la grille dans la tonalité transposée ; inclure le décalage dans l'export ; setlists ; passage direct au morceau suivant ; défilement automatique ; import d'une progression de Key Shift ; partage d'un seul morceau ; plus de deux accords par mesure.

## Données des utilisateurs
Un déploiement ne touche pas au localStorage. Le risque vient d'un changement de format. Avant la première version qui change le modèle (pas fait à ce jour) : test qui relit une vraie bibliothèque de la version précédente, copie automatique avant conversion, refus d'écrire sur des données venues d'une version plus récente (la copie hors ligne peut être ancienne, et elle perd les champs qu'elle ne connaît pas).

## Façon de travailler
- Une version semver par livraison, commit en français (ce qui change + comment c'est testé), push sur `main`, vérifier le run GitHub Actions.
- Réglages du dépôt (Pages, etc.) : pas modifiables par Claude, donner les clics à faire.
- Réponses courtes : ce qui a changé, comment c'est vérifié, quoi tester sur le téléphone.
- Piège : dans les Chrome récents, `scrollTo` et `scrollIntoView` renvoient une valeur. Toujours des accolades : `useEffect(() => { window.scrollTo(0, 0); })`.
