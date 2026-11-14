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
    * Adaptation des couleurs : `page.tsx` et `CatalogClient.tsx` terminés.
    * **Reprise prévue demain :** adapter les couleurs de `DashboardStats.tsx` puis `CardItem.tsx` (ils sont refondus aux Étapes 3 et 2), puis les modales restantes (`slate-*` / `amber-*` encore présents).

* **Étape 2 : L'Effet "Carte Physique" (`CardItem.tsx`)**
  * Transformation de la carte en élément physique interactif.
  * Implémentation d'un **effet Tilt 3D** (via `react-parallax-tilt` ou `framer-motion`) couplé à un calque superposé simulant un **reflet holographique dynamique** au survol.

* **Étape 3 : Tableau de Bord Financier Premium (`DashboardStats.tsx`)**
  * Refonte façon "Widget financier premium", potentiellement structuré en *Bento Grid*.
  * Intégration de **compteurs animés** (type `CountUp`) à l'apparition pour afficher la progression des prix et du PNL.
  * Vérification de la lisibilité parfaite des chiffres (typographies claires, contrastes élevés).

* **Étape 4 : Modales, Tooltips et Micro-interactions**
  * Remplacement des pop-ups brutaux par des effets d'apparition en rebond (spring physics) ou fondu fluide.
  * Application d'effets de **Glassmorphism & Floutage** (`backdrop-blur` / verre dépoli) pour les modales, la barre de navigation et **surtout les Tooltips de Recharts**.
  * Ajout de retours visuels subtils sur toutes les actions (survol de filtres, boutons).