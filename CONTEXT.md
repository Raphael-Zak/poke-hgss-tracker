# Document d'Architecture et d'État du Projet : poke-hgss-tracker

Ce document sert de référence absolue pour la reprise de l'ingénierie du projet. Il décrit un outil full-stack de suivi de collection et de cotation financière ciblant 51 cartes spécifiques du JCC Pokémon (31 Prime, 20 moitiés de Légende gérées indépendamment).

## 1. Stack Technique

* **Framework :** Next.js (App Router, version 14/15+)
* **Langage :** TypeScript (typage strict activé)
* **Styling :** Tailwind CSS + `clsx` / `tailwind-merge`
* **Icônes :** Lucide React
* **Base de données & Auth :** Supabase (PostgreSQL, Supabase Auth pour le mode Admin)
* **Graphiques (à venir) :** Recharts
* **Déploiement prévu :** Vercel (Hébergement) + GitHub Actions (Scraping)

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

## 4. Backlog : Prochaines Fonctionnalités à Implémenter

* **Étape 7 — Moteur de Validation des Prix et Graphiques :**
* Développement de l'interface d'administration pour valider/rejeter les ventes du sas (`pending_scraped_sales`).
* Implémentation de l'**algorithme de pondération des lots** : si un lot est vendu, son prix doit être divisé et attribué à chaque carte au prorata de leur cote respective actuelle.
* Intégration de `Recharts` dans les modales ou pages de détails pour afficher la courbe d'évolution de la cote de chaque carte.


* **Étape 8 — Automatisation du Scraping :** Création d'un script Node.js (Playwright ou Cheerio) ciblant les ventes réussies eBay FR (exclusion stricte des cartes gradées PCA/PSA/etc. et des états *Poor/Played*), exécuté par une tâche CRON via GitHub Actions.
* **Étape 9 — Mise en Production :** Déploiement sur Vercel et liaison au sous-domaine `cartes.raphael-zakrzewski.fr`.

## 5. Points d'Attention et Règles de Développement

* **Variables d'Environnement :** Ne jamais générer ou commiter le fichier `.env.local`. Le projet utilise `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, et `SUPABASE_SERVICE_ROLE_KEY`. Les nouvelles variables doivent impérativement être documentées dans `.env.example`.
* **Composants Next.js :** Séparation stricte entre les Server Components (pour le fetch Supabase initial) et les Client Components (marqués avec `'use client'` pour l'interactivité, les modales et le filtrage).
* **Opt-out Next.js Image :** Ne **jamais** implémenter le composant `<Image>` de `next/image` pour les cartes. Le projet doit continuer d'utiliser la balise HTML `<img>` avec l'attribut `loading="lazy"` combiné au fallback, afin de ne pas exploser la limite gratuite d'optimisation d'images de Vercel (5000 images/mois).
* **Gestion des Rééditions :** Attention aux IDs spécifiques des cartes anniversaires (Lanssorien `swshp-swsh132`, Ectoplasma `cel30c-94`, Darkrai/Cresselia `cel30c-99` et `cel30c-100`). Leurs requêtes de recherche eBay devront être strictement isolées par mots-clés (ex: "30 ans") pour que leur prix (généralement plus bas) ne pollue pas la cote des cartes originales du bloc Triomphe.
* **Confidentialité & Calcul Financier :** Les indicateurs financiers personnels (prix d'achat unitaire, coût total investi, PNL unitaire et global) ne sont jamais publics : ils sont affichés uniquement lorsque `isAdmin` est actif. Le PNL global est calculé exclusivement sur les cartes possédées dont `purchase_price` est non nul.
* **Ne devine jamais : S'il te manque des informations (le contenu d'un fichier spécifique, la structure exacte d'une table Supabase, ou la logique métier d'une fonctionnalité), n'invente pas le code. Arrête-toi et pose-moi des questions ciblées.
* **Validation avant action : Avant de modifier massivement plusieurs fichiers ou d'installer de nouvelles dépendances, explique-moi brièvement ton plan et demande ma validation.
* **Mise à jour du contexte : Si nous prenons une décision architecturale importante lors de nos échanges, rappelle-moi de mettre à jour ce fichier `CONTEXT.md`.