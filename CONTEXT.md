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
* **Déploiement prévu :** Vercel (Hébergement) + GitHub Actions (Scraping automatisé)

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

## 4. Backlog : Prochaines Fonctionnalités à Implémenter

* **Étape 9 — Mise en Production :** Déploiement sur Vercel et liaison au sous-domaine `cartes.raphael-zakrzewski.fr`.

## 5. Points d'Attention et Règles de Développement

* **Variables d'Environnement :** Ne jamais générer ou commiter le fichier `.env.local`. Le projet utilise `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, et `SUPABASE_SERVICE_ROLE_KEY` (qui doivent également être configurées dans les *Repository Secrets* de GitHub Actions pour le scraping automatique). Les nouvelles variables doivent impérativement être documentées dans `.env.example`.
* **Composants Next.js :** Séparation stricte entre les Server Components (pour le fetch Supabase initial) et les Client Components (marqués avec `'use client'` pour l'interactivité, les modales et le filtrage).
* **Opt-out Next.js Image :** Ne **jamais** implémenter le composant `<Image>` de `next/image` pour les cartes. Le projet doit continuer d'utiliser la balise HTML `<img>` avec l'attribut `loading="lazy"` combiné au fallback, afin de ne pas exploser la limite gratuite d'optimisation d'images de Vercel (5000 images/mois).
* **Gestion des Rééditions :** Attention aux IDs spécifiques des cartes anniversaires (Lanssorien `swshp-swsh132`, Ectoplasma `cel30c-94`, Darkrai/Cresselia `cel30c-99` et `cel30c-100`). Leurs requêtes de recherche eBay devront être strictement isolées par mots-clés (ex: "30 ans") pour que leur prix (généralement plus bas) ne pollue pas la cote des cartes originales du bloc Triomphe.
* **Confidentialité & Calcul Financier :** Les indicateurs financiers personnels (prix d'achat unitaire, coût total investi, PNL unitaire et global) ne sont jamais publics : ils sont affichés uniquement lorsque `isAdmin` est actif. Le PNL global est calculé exclusivement sur les cartes possédées dont `purchase_price` est non nul.
* **Ne devine jamais : S'il te manque des informations (le contenu d'un fichier spécifique, la structure exacte d'une table Supabase, ou la logique métier d'une fonctionnalité), n'invente pas le code. Arrête-toi et pose-moi des questions ciblées.
* **Validation avant action : Avant de modifier massivement plusieurs fichiers ou d'installer de nouvelles dépendances, explique-moi brièvement ton plan et demande ma validation.
* **Mise à jour du contexte : Si nous prenons une décision architecturale importante lors de nos échanges, rappelle-moi de mettre à jour ce fichier `CONTEXT.md`.