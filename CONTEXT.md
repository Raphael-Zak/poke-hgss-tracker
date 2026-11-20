# Document d'Architecture et d'État du Projet : poke-hgss-tracker

Ce document sert de référence absolue pour la reprise de l'ingénierie du projet. Il décrit un outil full-stack de suivi de collection et de cotation financière ciblant 51 cartes spécifiques du JCC Pokémon (31 Prime, 20 moitiés de Légende gérées indépendamment).

## 1. Stack Technique

* **Framework :** Next.js (App Router, version 14/15+)
* **Langage :** TypeScript (typage strict activé)
* **Styling :** Tailwind CSS + `clsx` / `tailwind-merge`
* **Icônes :** Lucide React
* **Base de données & Auth :** Supabase (PostgreSQL, Supabase Auth pour le mode Admin)
* **Graphiques :** Recharts (courbes d'évolution, moyenne glissante et lignes de repère d'achat)
* **Scraping :** Playwright (Chromium headless) + `tsx` (Script CLI & API)
* **Déploiement :** Vercel (Hébergement Serverless) + GitHub Actions (Scraping automatisé) + domaine personnalisé `cartes.raphael-zakrzewski.fr`

## 2. Architecture de la Base de Données (PostgreSQL / Supabase)

La base de données est hébergée dans le Cloud pour garantir une synchronisation parfaite entre les multiples environnements de développement du développeur. La sécurité est assurée par des polices **Row Level Security (RLS)** : lecture publique ouverte, écriture strictement réservée à l'administrateur authentifié.

* **`cards` :** Table de référence des 51 cartes (Prime, Légende Haut, Légende Bas). Contient les métadonnées (nom, extension, numérotation), les requêtes de recherche pré-formatées pour eBay, la cote initiale et la cote actuelle du marché (`current_market_price`).
* **`collection_items` :** Table liée en 1:1 à `cards`. Stocke l'état de la collection personnelle (`is_owned`), le prix d'achat, la date, l'état de la carte (Mint, Near Mint, etc.) et des notes de provenance.
* **`price_history` :** Stocke chaque vente unitaire réussie ou pondérée.
* **`pending_scraped_sales` :** Fait office de "sas de validation" pour les données brutes remontées par le futur scraper eBay avant validation manuelle par l'administrateur.
* **Logique Serveur (Trigger SQL) :** La fonction `recalculate_card_market_price()` est accrochée à `price_history`. À chaque insertion/suppression d'une vente, elle recalcule **instantanément** la moyenne glissante des 5 dernières ventes et met à jour le champ `current_market_price` de la table `cards`.

## 3. Fonctionnalités Terminées et Fonctionnelles (Livrées)

* **Workflow Multi-PC :** Dépôt Git initialisé et configuré pour éviter les conflits entre deux postes de travail Windows.
* **Injection des Données (Seed) :** La route idempotente `/api/seed` est fonctionnelle. Elle injecte les 51 cartes (incluant les rééditions 25 ans et 30 ans Collection Classique), initialise les emplacements de collection sans écraser les données existantes, et amorce l'historique de prix de départ.
* **Catalogue Interactif Client (`CatalogClient.tsx`) :** Affichage asynchrone ultra-rapide des cartes avec filtrage multicritères en temps réel (par recherche textuelle, catégorie, sous-type Haut/Bas, possession et extension) et tri dynamique (prix, ordre, alphabétique).
* **Affichage Résilient des Cartes (`CardItem.tsx`) :** Utilisation de balises natives `<img>` (pour économiser les quotas Vercel) pointant vers les CDN haute définition de TCGdex (VF). Une mécanique de *fallback* automatique (`onError`) bascule sur le CDN anglophone pokemontcg.io si le scan français est indisponible.
* **Authentification Administrateur (`AdminLoginModal.tsx`) :** Fenêtre modale connectée à Supabase Auth permettant au propriétaire de déverrouiller l'interface.
* **Gestionnaire de Collection (`EditCollectionModal.tsx`) :** Modale d'édition permettant de marquer une carte comme possédée, de saisir les données d'acquisition, et de calculer en direct la plus-value ou moins-value latente. L'UI du catalogue se met à jour instantanément à l'enregistrement.
* **Tableau de Bord Financier et Statistiques (`DashboardStats.tsx`) :** Section réactive au-dessus du catalogue affichant les barres de progression (Globale, Prime, Légende), la valeur marchande de la collection et le budget restant estimé (publics), ainsi que le coût total investi et le PNL latent en € et % (strictement réservés au mode Administrateur et calculés uniquement sur les cartes possédées ayant un `purchase_price` renseigné).
* **Courbes d'Évolution et Historique Détaillé (`CardDetailsModal.tsx`) :** Modale de consultation publique (accessible via le bouton "Cote & Historique" ou un clic sur la carte) affichant pour chaque carte le graphique `Recharts` avec le prix unitaire retenu, la courbe de la moyenne glissante (5 dernières ventes) et le repère d'achat personnel si connecté en Admin. Liste chronologique des ventes (`SINGLE`, `LOT_WEIGHTED`, `MANUAL_INIT`) avec lien source, détails d'état et badge "Top 5 actif". Possibilité pour l'administrateur de purger une vente erronée (recalcul instantané de la cote via trigger).
* **Sas de Validation des Prix et Pondération des Lots (`SalesValidationModal.tsx`) :**
  * Sas d'administration accessible depuis la barre d'outils avec compteur de ventes `PENDING` en attente.
  * Validation ou rejet des annonces trouvées sur eBay avec affectation intelligente des cartes (`matched_card_ids`).
  * Moteur de saisie manuelle de ventes (unitaires ou lots).
  * **Algorithme de pondération des lots** : répartition automatique du prix du lot au prorata des cotes de marché actuelles des cartes sélectionnées, prise en compte d'une part optionnelle "hors-tracker / autres cartes", et possibilité de surcharges manuelles des prix attribués avant validation.
  * Outil de simulation de ventes de test (unitaires et lots) pour valider le pipeline avant l'étape de scraping automatique.
* **Scraper Automatisé eBay FR (`ebay-scraper.ts`, `scrape-ebay.ts` & GitHub Actions) :**
  * **Moteur Playwright (Chromium headless)** ciblant les ventes réussies sur `ebay.fr` (`LH_Sold=1&LH_Complete=1&_sop=13`) avec gestion anti-bot, pagination sécurisée et arrêt avant les résultats approximatifs.
  * **Filtrage anti-pollution strict** : exclusion automatique des cartes gradées (`PCA`, `PSA`, `BGS`, `CGC`, etc.), des langues étrangères (`US`, `EN`, `JAP`, etc.), des mauvais états (`Poor`, `Played`, `HP`, `MP`, `Damaged`) et des accessoires/faux produits (`Proxy`, `Custom`, `Vide`).
  * **Cloisonnement strict des rééditions 30 ans** (`cel30c-94`, `cel30c-99`, `cel30c-100`) par rapport aux cartes originales du bloc Triomphe (`hgss4-94`, `hgss4-99`, `hgss4-100`).
  * **Détection intelligente des Duos Légende & Lots** : identification automatique des paires complètes (`[card.id, card.legend_pair_id]`) et des lots multi-cartes du set, avec activation du flag `is_lot_suspected`.
  * **Déduplication & Sas** : déduplication stricte par `ebay_item_id` et insertion unitaire dans `pending_scraped_sales` au statut `PENDING`.
  * **Déclenchements multiples** :
    * En local via l'interface Admin (`/api/scrape` connecté à `SalesValidationModal.tsx`).
    * En ligne de commande via `npm run scrape` (toutes les cartes), `npm run scrape:test` (3 premières) ou options `--card=<id>` et `--limit=<n>`.
    * En tâche CRON automatisée via GitHub Actions (`.github/workflows/ebay-scraper.yml`) chaque nuit à 03h00 UTC et sur demande (`workflow_dispatch`).
* **Préparation & Sécurisation Production (`layout.tsx`, `/api/seed`, `/api/scrape`) :**
  * Configuration SEO / OpenGraph complète : `metadataBase` pointant vers `https://cartes.raphael-zakrzewski.fr`, balise `<html lang="fr">` et cartes de partage social.
  * Sécurisation des routes API sensibles : `/api/seed` et `/api/scrape` exigent un token `Bearer` Supabase de session administrateur valide en production.
  * Isolation de l'environnement Serverless Vercel sur `/api/scrape` (Chromium lourd exécuté dans GitHub Actions avec secrets cloud pour préserver les quotas et performances de Vercel).
  * Validation stricte du build de production (`npm run build` et `npm run lint` validés à 100% avec 0 erreur).

## 4. État du Projet & Procédure de Déploiement Final

Toutes les 9 étapes du cahier des charges sont intégralement implémentées, testées et validées.

### Procédure de Déploiement en Production :
1. **GitHub** : Pousser le code sur la branche `main` (`git push origin main`).
2. **Vercel** :
   * Importer le dépôt `poke-hgss-tracker`.
   * Définir les 3 variables d'environnement dans les paramètres Vercel : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, et `SUPABASE_SERVICE_ROLE_KEY`.
   * Lancer le déploiement.
3. **Domaine & DNS** :
   * Ajouter le domaine `cartes.raphael-zakrzewski.fr` dans Vercel (Project Settings → Domains).
   * Configurer l'entrée DNS chez le registrar : CNAME `cartes` vers `cname.vercel-dns.com.`.
4. **Supabase Auth** :
   * Définir `https://cartes.raphael-zakrzewski.fr` comme **Site URL** dans Supabase Dashboard → Authentication → URL Configuration.

## 5. Points d'Attention et Règles de Développement

* **Variables d'Environnement :** Ne jamais générer ou commiter le fichier `.env.local`. Le projet utilise `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, et `SUPABASE_SERVICE_ROLE_KEY`.
* **Composants Next.js :** Séparation stricte entre les Server Components et les Client Components.
* **Opt-out Next.js Image :** Ne **jamais** implémenter le composant `<Image>` de `next/image` pour les cartes. Utiliser la balise HTML `<img>` avec l'attribut `loading="lazy"`.
* **Ne devine jamais :** S'il te manque des informations (contenu d'un fichier, structure de table, logique métier), n'invente pas le code. Arrête-toi et pose-moi des questions ciblées.
* **Validation avant action :** Avant de modifier massivement plusieurs fichiers ou d'installer de nouvelles dépendances, explique-moi brièvement ton plan et demande ma validation.
* **Mise à jour du contexte :** Si nous prenons une décision architecturale importante lors de nos échanges, rappelle-moi de mettre à jour ce fichier `CONTEXT.md`.

## 6. Objectifs Actuels : Refonte Graphique Avancée (Dynamique & Premium)

Le projet entre dans une phase de refonte majeure de l'interface utilisateur. L'objectif est de créer une expérience **dynamique, vivante et haut de gamme**, tout en conservant une ergonomie irréprochable. Pour faciliter le travail avec l'assistant de développement, cette refonte est découpée en étapes séquentielles.

**Règles globales pour la refonte (Applicables à toutes les étapes) :**
* **Couleur accent :** Un vert sobre et élégant (évoquant l'investissement et le type Plante). **Règle absolue :** Ne pas coder les couleurs en dur dans les classes utilitaires (`text-green-500`), mais définir des variables CSS (ex: `--accent-primary`) dans `globals.css` pour que `next-themes` bascule d'un vert forêt en mode clair à un vert néon/lumineux en mode sombre.
* **Écosystème & UI :** L'assistant est encouragé à proposer l'installation de bibliothèques d'animation (ex: `framer-motion`) et l'utilisation de composants Tailwind modernes (ex: **Aceternity UI**, **Magic UI**).
* **Performances :** Les animations ne doivent pas alourdir drastiquement le *bundle size* initial. L'assistant doit privilégier les imports dynamiques (`next/dynamic`) ou isoler strictement le code d'animation dans les *Client Components* concernés.

### Plan d'Action (À exécuter étape par étape) :

* **Étape 1 : Socle Visuel et Thème (`layout.tsx` / `globals.css`)**
  * Mise en place du moteur de variables de thème CSS.
  * Intégration d'un mode sombre/clair fluide.
  * Remplacement des fonds unis par des fonds complexes dynamiques (dégradés radiaux, mesh gradients, ou composants type *Aurora Background* / *Background Beams*).

  * **Décisions d'architecture (Étape 1, en cours) :**
    * `next-themes` en mode `class` (`ThemeProvider.tsx` dans `layout.tsx`, `defaultTheme="system"`). Le variant Tailwind `dark:` suit la classe `.dark` via `@custom-variant`.
    * Variables sémantiques dans `globals.css` (`--background`, `--foreground`, `--surface`, `--border`, `--muted`, `--accent-primary`, `--accent-secondary`, `--accent-foreground`), exposées en utilitaires : `bg-surface`, `border-border`, `text-muted`, `text-accent`, etc. Ne plus utiliser `slate-*` / `amber-*` en dur.
    * Fond dynamique en CSS pur (mesh gradient animé sur `body::before`, désactivé avec `prefers-reduced-motion`). Les conteneurs principaux ne doivent donc pas avoir de fond uni opaque.
    * `ThemeToggle.tsx` placé dans le header de `page.tsx`.
    * Adaptation des couleurs : `page.tsx`, `CatalogClient.tsx`, `DashboardStats.tsx` et `CardItem.tsx` terminés.
    * Variables sémantiques supplémentaires (clair / sombre) dans `globals.css` : `--accent-tertiary` (teal, utilitaire `accent-tertiary`), `--negative` (perte / moins-value, `text-negative`), `--accent-prime` (ambre, `text-prime`, `bg-prime/15`) et `--accent-legend` (violet, `text-legend`, `bg-legend/15`). **Les couleurs ambre (Prime) et violette (Légende) sont voulues** pour distinguer visuellement les deux catégories : toujours passer par `prime` / `legend`, jamais `amber-*` / `purple-*` en dur.
    * **Modales adaptées :** `AdminLoginModal`, `CardDetailsModal`, `EditCollectionModal` et `SalesValidationModal` utilisent les variables sémantiques (overlay `bg-background/80 backdrop-blur-md`, panneaux `bg-surface`, champs `bg-foreground/5`, bordures `border-border`, textes `foreground` / `muted`, actions `accent`, erreurs `negative`, catégories `prime` / `legend`). Les courbes Recharts utilisent `var(--accent-primary)` (prix), `var(--accent-tertiary)` (moyenne glissante), `var(--accent-secondary)` (repère d'achat), `var(--border)` et `var(--muted)`. **L'Étape 1 (adaptation des couleurs) est terminée** après revue visuelle.
    * **Ajustements post-revue :** fond animé accentué (`mesh-drift` 14 s, amplitude et rotation accrues) ; `color-scheme: light/dark` posé sur `:root` / `.dark` (menus `<select>` natifs au bon thème) et `<option>` en `bg-background text-foreground` ; boutons filtres Prime / Légende en `bg-prime` / `bg-legend` ; nouvelles variables `--accent-lot` (orange, `text-lot`, `bg-lot/15`) pour identifier les **ventes en lot** (le violet est réservé à la catégorie Légende) et `--accent-average` (bleu foncé en clair `#1e3a8a`, bleu ciel en sombre, `text-average`) pour la **moyenne glissante** du graphique Recharts.

* **Étape 2 : L'Effet "Carte Physique" (`CardItem.tsx`) — TERMINÉE ET VALIDÉE**
  * Tilt 3D (angle max **16°**) + reflet **argenté sobre** (aucune irisation arc-en-ciel : balayage blanc diagonal + halo spéculaire doux suivant le curseur) **en CSS pur, sans dépendance** : hook `src/hooks/useCardTilt.ts` (Pointer Events + `requestAnimationFrame`, met à jour les variables CSS `--rx/--ry/--mx/--my/--hover` sans re-render React ; souris uniquement). Styles `.card-tilt` / `.card-holo` dans `globals.css`.
  * Décision : **intensité et style du reflet identiques sur toutes les cartes** (possédées, Prime, Légende : aucune distinction). Désactivé sur écrans tactiles (`hover: none`) et avec `prefers-reduced-motion`.
  * Les handlers sont posés sur le conteneur fixe du visuel ; seul le calque interne tourne.
  * **Fond du site (décision finale) :** "poussière d'étoiles" organique **sans `radial-gradient`** (qui créait un effet carrelage) : deux SVG inline en data-URI de grande taille (`body::before` 900 px, ~55 points fins avec dérive de 120 s ; `body::after` 1100 px, ~20 points qui pulsent), cercles placés à des coordonnées pseudo-aléatoires, `mask-repeat: repeat`. Cercles utilisés comme **masque CSS** (`mask-image` / `-webkit-mask-image`) sur un calque coloré par `--dust-color` (vert sapin `#15803d` en clair, vert néon clair `#86efac` en sombre) ; intensité via `--dust-opacity` (0,40 clair / 0,28 sombre) et pic à `--dust-peak` (`0.92`). Scintillement : 3 calques (`body::after` 1100 px, `html::before` 1300 px, `html::after` 1000 px, rayons contenus entre 1,1 et 1,6 px) qui font un fondu doux et désynchronisé (`dots-twinkle`, cycles de 4 / 5 / 6 s) ; `body::before` (~55 points fins) dérive sur 120 s. **Parallaxe au scroll** via scroll-driven animations (`animation-timeline: scroll(root)` sous `@supports`) : animation de `mask-position` (1000 à 2800 px selon le calque, donc sans bordure visible). Animations coupées avec `prefers-reduced-motion`. Mesh gradient, grain SVG et grilles de points ont été abandonnés ; seule `--glow-1` est conservée pour le halo des cartes (`CardItem.tsx`), `--glow-2` et `--glow-3` ayant été supprimées.
  * **Menus déroulants :** `<select>` natifs remplacés par `FilterSelect.tsx` (composant React custom : état ouvert/fermé, `ul`/`li`, survol `bg-accent`, clic extérieur, clavier ↑ ↓ Entrée Échap). La barre d'outils du catalogue est en `relative z-20` pour passer au-dessus des cartes.

* **Étape 3 : Tableau de Bord Financier Premium (`DashboardStats.tsx` & `AnimatedCounter.tsx`) — TERMINÉE ET VALIDÉE**
  * **Compteurs animés (`src/components/AnimatedCounter.tsx`) :** composant maison sans dépendance basé sur `requestAnimationFrame` (délai initial de 250 ms puis courbe *ease-out cubic* sur 1700 ms, respect de `prefers-reduced-motion`). Formatage financier français via `Intl.NumberFormat('fr-FR')` (`1 234,50 €`), police `font-mono tabular-nums` + calque fantôme (`inline-grid` avec valeur finale invisible) pour verrouiller la largeur exacte et empêcher tout tremblement horizontal pendant le défilement.
  * **Architecture *Bento Grid* (`src/components/DashboardStats.tsx`) :**
    * **Visiteur Public :** 1 seule carte financière centrée et mise en valeur ("Valeur Totale Estimée" du Master Set des 51 cartes).
    * **Mode Administrateur :** 4 cartes sur 12 colonnes ("Valeur Totale Estimée" + 3 cartes privées : "Valeur de ma Collection", "Coût Total Investi", et "PNL Latent" avec cadenas et couleurs dynamiques `accent` / `negative`).
    * **Panneau inférieur pleine largeur :** les 3 jauges Master Set (Globale `accent`, Prime `prime`, Légende `legend`) séparées par des diviseurs verticaux sur grand écran.

* **Étape 4 : Modales, Tooltips et Micro-interactions — TERMINÉE ET VALIDÉE**
  * **Glassmorphism & Animations Spring (`src/app/globals.css`) :** variable `--surface-glass` (opacité 94 % clair / sombre) et classes `.glass-panel`, `.glass-tooltip`, `.modal-backdrop-enter` (fondu 250 ms), `.modal-panel-enter` (rebond spring 380 ms) et `.dropdown-enter` (240 ms).
  * **Les 4 modales (`AdminLoginModal`, `EditCollectionModal`, `CardDetailsModal`, `SalesValidationModal`) :** habillage verre dépoli `.glass-panel`, animation d'entrée spring, fermeture ergonomique au clic sur le backdrop ou via la touche `Escape`, et harmonisation du contraste des bannières d'alerte (`bg-negative/15`, `bg-accent/15`).
  * **Tooltip Recharts en verre dépoli (`CardDetailsModal.tsx`) :** habillage `.glass-tooltip dropdown-enter` avec fond opaque à 94 %, alignement propre labels à gauche / montants à droite en `font-mono tabular-nums`, pastilles de couleur (`bg-accent` / `bg-average`) et curseur vertical pointillé (`#4ade80`).

* **Clôture & Finitions UI :**
  * **Navbar unifiée (`CatalogClient.tsx` / `page.tsx`) :** le header sticky a été déplacé dans `CatalogClient.tsx` pour intégrer directement les contrôles d'authentification Admin (`Connexion Admin`, `Sas de Validation & Cotes`, `Déconnexion`) à côté du `ThemeToggle`, en supprimant le doublon de valeur totale dans la Navbar et la bannière intermédiaire sous le header.
  * **Mise en valeur Hero (`DashboardStats.tsx`) :** suppression du bloc d'introduction textuel dans `page.tsx` et mise en valeur de la carte « Valeur Totale Estimée » (typography agrandie, padding renforcé).
  * **Nettoyage :** suppression des variables CSS inutilisées (`--glow-2`, `--glow-3`) dans `globals.css`.
  * **Micro-interactions, Hero & Navigation (`page.tsx`, `DashboardStats.tsx`, `FilterSelect.tsx`, `CatalogClient.tsx`, `CardItem.tsx`) :** suppression du bandeau d'introduction dans `page.tsx` pour épurer le haut de page et promotion de la carte "Valeur Totale Estimée" en véritable widget Hero (`p-6 sm:p-8`, `text-4xl sm:text-5xl` en mode public) ; header en `backdrop-blur-xl`, menu déroulant animé en verre dépoli opaque, retours tactiles `active:scale-[0.97]` / `active:scale-[0.98]` sur l'ensemble des boutons, et nettoyage complet des dernières couleurs codées en dur.