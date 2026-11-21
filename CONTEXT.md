# Document d'Architecture et d'État du Projet : `poke-hgss-tracker`

Ce document constitue la référence technique absolue du projet. Il décrit l'architecture finale d'un outil full-stack de suivi de collection et de cotation financière ciblant **51 cartes spécifiques du JCC Pokémon** : **31 cartes Prime** et **20 moitiés de Légende** gérées indépendamment (incluant les rééditions 25 ans et 30 ans Collection Classique).

* **Statut du projet :** **Déployé en production** sur `https://cartes.raphael-zakrzewski.fr` (100 % des fonctionnalités métier, scrapers et refonte graphique avancée livrés, testés et validés ; `npm run build` et `npm run lint` à 0 erreur).

---

## 1. Règles de Développement & Garde-fous IA (Priorité Haute)

* **Variables d'Environnement :** Ne jamais générer, lire ni commiter le fichier `.env.local`. Le projet utilise strictement `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, et `SUPABASE_SERVICE_ROLE_KEY`.
* **Composants Next.js :** Maintenir une séparation stricte entre les *Server Components* et les *Client Components* (isoler les animations et l'interactivité dans les *Client Components* pour préserver le *bundle size* initial).
* **Opt-out `next/image` :** Ne **jamais** utiliser le composant `<Image>` de `next/image` pour les cartes (préservation des quotas Vercel). Utiliser exclusivement la balise HTML native `<img>` avec `loading="lazy"`.
* **Zéro couleur codée en dur :** Ne **jamais** utiliser de classes Tailwind de couleurs brutes (`slate-*`, `amber-*`, `purple-*`, `green-*`, etc.). Utiliser exclusivement les variables CSS sémantiques définies dans `src/app/globals.css` (`bg-surface`, `text-accent`, `text-prime`, `text-legend`, `text-lot`, `text-average`, `text-negative`, etc.).
* **Zéro supposition :** En cas de doute sur la structure d'une table, d'un fichier ou d'une règle métier, ne jamais inventer le code — s'arrêter et poser des questions ciblées.
* **Validation avant action massive :** Avant de modifier plusieurs fichiers ou d'installer une dépendance, présenter brièvement le plan et demander la validation de l'utilisateur.
* **Maintien du contexte :** Rappeler de mettre à jour ce fichier `CONTEXT.md` après toute décision architecturale importante.

---

## 2. Stack Technique & Environnement de Production

### Stack Applicative
* **Framework :** Next.js (App Router, version `16.4.6`)
* **Langage :** TypeScript (typage strict activé)
* **Styling & Thème :** Tailwind CSS + `clsx` / `tailwind-merge` + `next-themes` (`ThemeProvider.tsx` dans `layout.tsx`, mode `class`, `defaultTheme="system"`, variant Tailwind `dark:` piloté par `.dark` via `@custom-variant`)
* **Icônes :** Lucide React
* **Graphiques :** Recharts (courbes d'évolution, moyenne glissante et repère d'achat)
* **Base de données & Auth :** Supabase (PostgreSQL Cloud + Row Level Security + Supabase Auth)
* **Scraping & CLI :** Playwright + `tsx`
  * **eBay FR :** Chromium headless (`ebay-scraper.ts`, `scrape-ebay.ts`)
  * **Cardmarket :** Brave avec profil persistant (`scripts/reset-and-seed-cardmarket.ts`)
* **Workflow Multi-PC :** Dépôt Git configuré pour la synchronisation sans conflit entre deux postes de travail Windows.

### Infrastructure de Production & SEO
* **Hébergement :** Vercel (Serverless, déployé depuis la branche `main` GitHub, avec les 3 variables d'environnement Supabase configurées).
* **Domaine & DNS :** `cartes.raphael-zakrzewski.fr` rattaché dans Vercel, entrée DNS `CNAME` `cartes` pointant vers `cname.vercel-dns.com.`.
* **Automatisation :** GitHub Actions (`.github/workflows/ebay-scraper.yml`) exécutant Chromium dans le Cloud pour préserver les quotas Serverless Vercel.
* **Supabase Auth :** **Site URL** configurée sur `https://cartes.raphael-zakrzewski.fr` (Supabase Dashboard → Authentication → URL Configuration).
* **SEO & Indexation (`src/app/layout.tsx`) :**
  * `metadataBase` pointant vers `https://cartes.raphael-zakrzewski.fr`, balise `<html lang="fr">`, métadonnées OpenGraph et cartes de partage social.
  * Validation **Google Search Console** active via `verification.google` dans `layout.tsx` (propriété validée et indexation demandée).

---

## 3. Architecture Base de Données (Supabase) & Routes API

### Schéma PostgreSQL & Sécurité (RLS)
La sécurité est assurée par des polices **Row Level Security (RLS)** : lecture publique ouverte, écriture strictement réservée à l'administrateur authentifié.

* **`cards` :** Table de référence des 51 cartes (`Prime`, `Légende Haut`, `Légende Bas`). Contient les métadonnées (nom, extension, numérotation), le lien de paire Légende (`legend_pair_id`), les requêtes de recherche pré-formatées pour eBay, la cote initiale et la cote actuelle du marché (`current_market_price`).
* **`collection_items` :** Table liée en `1:1` à `cards`. Stocke l'état de la collection personnelle (`is_owned`), le prix d'achat (`purchase_price`), la date d'acquisition, l'état de la carte (`Mint`, `Near Mint`, etc.) et les notes de provenance.
* **`price_history` :** Stocke chaque vente unitaire réussie ou pondérée (`SINGLE`, `LOT_WEIGHTED`, `MANUAL_INIT`).
* **`pending_scraped_sales` :** Sas de validation stockant les annonces brutes remontées par le scraper eBay (statut `PENDING`, `ebay_item_id`, `matched_card_ids`, `is_lot_suspected`) avant validation ou rejet par l'administrateur.
* **Trigger SQL (`recalculate_card_market_price()`) :** Accroché à `price_history`. À chaque insertion ou suppression d'une vente, il recalcule **instantanément** la moyenne glissante des **5 dernières ventes** (Top 5 actif) et met à jour `current_market_price` dans `cards`.

### Routes API & Commandes CLI
* **`/api/seed` :** Route idempotente d'injection des 51 cartes. Initialise les emplacements `collection_items` sans jamais écraser les données existantes et amorce l'historique de prix initial. Exige un token `Bearer` Supabase Admin valide en production.
* **`/api/scrape` :** Route de déclenchement du scraper eBay depuis l'interface Admin (`SalesValidationModal.tsx`). Exige un token `Bearer` Supabase Admin valide en production et est isolée en environnement Serverless Vercel.
* **Commandes CLI :**
  * `npm run seed:cardmarket` (`scripts/reset-and-seed-cardmarket.ts`, supporte `--resume`) : initialisation/mise à jour des cotes Cardmarket FR EX+.
  * `npm run scrape` : lance le scraping eBay FR sur les 51 cartes.
  * `npm run scrape:test` : lance le scraping eBay FR sur les 3 premières cartes.
  * Options CLI eBay : `--card=<id>` (cibler une carte précise) et `--limit=<n>` (limiter le nombre de cartes).

---

## 4. Système de Design & Variables CSS Actives (`src/app/globals.css`)

Le thème repose sur un moteur de variables CSS sémantiques basculant automatiquement entre le mode clair (`:root`, `color-scheme: light`) et le mode sombre (`.dark`, `color-scheme: dark`).

### Palette Sémantique Active

| Variable CSS | Utilitaire Tailwind | Rôle & Comportement (Clair / Sombre) |
| :--- | :--- | :--- |
| `--background` | `bg-background` | Fond global de l'application |
| `--foreground` | `text-foreground` | Texte principal |
| `--surface` | `bg-surface` | Panneaux, cartes et conteneurs standards |
| `--surface-glass` | *(via `.glass-panel` / `.glass-tooltip`)* | Surface verre dépoli à **94 % d'opacité** (clair et sombre) |
| `--border` | `border-border` | Bordures et séparateurs |
| `--muted` | `text-muted` | Textes secondaires et métadonnées |
| `--accent-primary` | `text-accent`, `bg-accent` | Couleur signature (vert forêt en clair / vert néon lumineux en sombre) |
| `--accent-secondary` | `text-accent-secondary` | Accent secondaire / ligne de repère d'achat Recharts |
| `--accent-tertiary` | `text-accent-tertiary` | Accent tertiaire (teal) |
| `--accent-foreground` | `text-accent-foreground` | Texte contrasté posé sur un fond `bg-accent` |
| `--accent-prime` | `text-prime`, `bg-prime`, `bg-prime/15` | Identité visuelle catégorie **Prime** (ambre) |
| `--accent-legend` | `text-legend`, `bg-legend`, `bg-legend/15` | Identité visuelle catégorie **Légende** (violet exclusif) |
| `--accent-lot` | `text-lot`, `bg-lot/15` | Identité visuelle des **ventes en lot** (orange) |
| `--accent-average` | `text-average`, `bg-average` | Courbe et pastille de **moyenne glissante** Recharts (bleu foncé `#1e3a8a` en clair / bleu ciel en sombre) |
| `--negative` | `text-negative`, `bg-negative/15` | Moins-values, pertes financières et alertes d'erreur |
| `--glow-1` | *(usage CSS interne)* | Halo lumineux des cartes (`CardItem.tsx`) |

### Fond Dynamique « Poussière d'Étoiles » & Parallaxe
* **Architecture sans `radial-gradient` :** Deux masques SVG inline en data-URI de grande taille avec cercles placés à des coordonnées pseudo-aléatoires (`mask-image` / `-webkit-mask-image`, `mask-repeat: repeat`) appliqués sur un calque coloré par `--dust-color` (vert sapin `#15803d` en clair, vert néon `#86efac` en sombre), modulé par `--dust-opacity` (`0.40` en clair / `0.28` en sombre) et `--dust-peak` (`0.92`).
* **Calques de dérive et scintillement :**
  * `body::before` (900 px, ~55 points fins) : dérive continue sur `120 s`.
  * `body::after` (1100 px, ~20 points), `html::before` (1300 px) et `html::after` (1000 px), rayons contenus entre `1,1` et `1,6 px` : fondu doux et désynchronisé (`dots-twinkle`, cycles de `4 s`, `5 s` et `6 s`).
* **Parallaxe au scroll :** Animations pilotées par le défilement (`animation-timeline: scroll(root)` sous `@supports`) déplaçant `mask-position` de `1000` à `2800 px` selon le calque, sans aucune bordure visible.
* **Accessibilité :** Toutes les animations de fond sont désactivées si `prefers-reduced-motion` est actif. Les conteneurs principaux n'ont pas de fond uni opaque afin de laisser transparaître les étoiles.

### Classes d'UI, Glassmorphism & Micro-interactions
* `.glass-panel` & `.glass-tooltip` : habillage verre dépoli appuyé sur `--surface-glass` (opacité 94 %).
* `.modal-backdrop-enter` (fondu `250 ms`), `.modal-panel-enter` (rebond spring `380 ms`), `.dropdown-enter` (`240 ms`).
* `.card-tilt` & `.card-holo` : classes CSS pilotant la rotation 3D et le reflet spéculaire argenté des cartes.
* Retours tactiles `active:scale-[0.97]` / `active:scale-[0.98]` généralisés sur l'ensemble des boutons interactifs.

---

## 5. Fonctionnalités Livrées (État Final Consolidé)

### 5.1 Scrapers & Alimentation des Cotes

#### Initialisation & Mise à jour Cardmarket (`scripts/reset-and-seed-cardmarket.ts`)
* **Exécution :** `npm run seed:cardmarket` via Playwright + Brave (profil navigateur persistant).
* **Ciblage :** Cotes Cardmarket filtrées strictement en **Français et état EX+ minimum** (`?language=2&minCondition=3`).
* **Mécaniques :** Résolution dynamique des `idExpansion`, gestion automatique du rate-limit, flag `--resume` pour reprendre sur interruption, et protection stricte de la table `collection_items` (aucune perte des données d'acquisition personnelle).
* **Couverture :** **51/51 cartes intégralement scrapées, injectées et validées** (incluant Lanssorien `swshp-swsh132`).

#### Scraper Automatisé eBay FR (`ebay-scraper.ts`, `scrape-ebay.ts` & GitHub Actions)
* **Moteur :** Playwright (Chromium headless) ciblant les ventes réussies sur `ebay.fr` (`LH_Sold=1&LH_Complete=1&_sop=13`) avec contournement anti-bot, pagination sécurisée et arrêt automatique avant les résultats approximatifs.
* **Filtrage anti-pollution strict :** Exclusion automatique des cartes gradées (`PCA`, `PSA`, `BGS`, `CGC`, etc.), des langues étrangères (`US`, `EN`, `JAP`, etc.), des mauvais états (`Poor`, `Played`, `HP`, `MP`, `Damaged`) et des faux produits/accessoires (`Proxy`, `Custom`, `Vide`).
* **Cloisonnement des rééditions 30 ans :** Séparation stricte des rééditions 30 ans (`cel30c-94`, `cel30c-99`, `cel30c-100`) par rapport aux cartes originales du bloc Triomphe (`hgss4-94`, `hgss4-99`, `hgss4-100`).
* **Détection des Duos Légende & Lots :** Identification automatique des paires complètes (`[card.id, card.legend_pair_id]`) et des lots multi-cartes du set avec activation du flag `is_lot_suspected`.
* **Déduplication & Sas :** Déduplication stricte par `ebay_item_id` et insertion dans `pending_scraped_sales` au statut `PENDING`.
* **Planification :** Exécution CRON chaque nuit à **03h00 UTC** et sur demande (`workflow_dispatch`) via `.github/workflows/ebay-scraper.yml`.

---

### 5.2 Navigation, Tableau de Bord Bento & Catalogue Client

#### Navbar Unifiée (`src/components/CatalogClient.tsx` & `src/app/page.tsx`)
* Header sticky en `backdrop-blur-xl` intégré directement dans `CatalogClient.tsx`.
* Regroupe à droite les contrôles d'authentification Administrateur (`Connexion Admin`, `Sas de Validation & Cotes` avec badge de ventes `PENDING`, `Déconnexion`) juste à côté du bouton de thème `ThemeToggle.tsx`.

#### Tableau de Bord Financier *Bento Grid* (`src/components/DashboardStats.tsx` & `src/components/AnimatedCounter.tsx`)
* **Compteurs animés (`AnimatedCounter.tsx`) :** Composant maison sans dépendance basé sur `requestAnimationFrame` (délai initial de `250 ms` puis courbe *ease-out cubic* sur `1700 ms`, respectant `prefers-reduced-motion`). Formatage monétaire français via `Intl.NumberFormat('fr-FR')` (`1 234,50 €`), police `font-mono tabular-nums` doublée d'un calque fantôme (`inline-grid` avec valeur finale invisible) verrouillant la largeur exacte pour éliminer tout tremblement horizontal.
* **Mode Visiteur Public :** 1 carte Hero centrée et mise en valeur (« Valeur Totale Estimée » du Master Set des 51 cartes, padding `p-6 sm:p-8`, typographie `text-4xl sm:text-5xl`).
* **Mode Administrateur :** Grille de 4 cartes sur 12 colonnes (« Valeur Totale Estimée » + 3 cartes privées avec cadenas : « Valeur de ma Collection », « Coût Total Investi » et « PNL Latent » en € et % avec coloration dynamique `text-accent` / `text-negative`, calculés uniquement sur les cartes possédées ayant un `purchase_price` renseigné).
* **Jauges Master Set :** Panneau inférieur pleine largeur regroupant les 3 barres de progression (Globale en `accent`, Prime en `prime`, Légende en `legend`) séparées par des diviseurs verticaux sur grand écran.

#### Catalogue Interactif & Menus Déroulants (`src/components/CatalogClient.tsx` & `src/components/FilterSelect.tsx`)
* **Filtrage & Tri en temps réel :** Recherche textuelle, catégorie (boutons filtres dédiés en `bg-prime` et `bg-legend`), sous-type Haut/Bas, possession et extension ; tri dynamique par prix, ordre du set ou ordre alphabétique.
* **Menu déroulant custom (`FilterSelect.tsx`) :** Composant React en verre dépoli opaque (`.dropdown-enter`) avec gestion d'état ouvert/fermé, liste `ul`/`li`, survol `bg-accent`, fermeture au clic extérieur et navigation complète au clavier (`↑`, `↓`, `Entrée`, `Échap`). La barre d'outils du catalogue est positionnée en `relative z-20` pour s'afficher au-dessus des cartes en 3D.

#### Cartes & Effet Physique 3D (`src/components/CardItem.tsx` & `src/hooks/useCardTilt.ts`)
* **Affichage résilient :** Balise native `<img>` pointant vers le CDN haute définition de **TCGdex (VF)** avec bascule automatique (`onError`) sur le CDN anglophone **pokemontcg.io** si le scan français est indisponible.
* **Effet Tilt 3D & Reflet Argenté :** Hook `useCardTilt.ts` (Pointer Events + `requestAnimationFrame`) mettant à jour les variables CSS `--rx`, `--ry`, `--mx`, `--my` et `--hover` directement sur le DOM sans re-render React.
  * Angle d'inclinaison maximal de **16°** + reflet **argenté sobre** (balayage blanc diagonal + halo spéculaire doux suivant le curseur, sans irisation arc-en-ciel).
  * **Uniformité :** Intensité et style du reflet strictement identiques sur toutes les cartes (possédées ou non, Prime ou Légende).
  * Les handlers sont attachés au conteneur fixe du visuel ; seul le calque interne pivote. Désactivé sur les écrans tactiles (`hover: none`) et avec `prefers-reduced-motion`.

---

### 5.3 Modales Glassmorphism & Graphiques Recharts

Toutes les modales partagent le socle visuel `.glass-panel` (overlay `bg-background/80 backdrop-blur-md`, entrée `.modal-backdrop-enter` + `.modal-panel-enter`), se ferment au clic sur le backdrop ou via la touche `Escape`, et utilisent des bannières d'alerte contrastées (`bg-negative/15`, `bg-accent/15`).

* **`AdminLoginModal.tsx` :** Authentification administrateur connectée à Supabase Auth.
* **`EditCollectionModal.tsx` :** Édition d'une carte de la collection (statut `is_owned`, prix et date d'achat, état, notes) avec calcul en direct de la plus-value ou moins-value latente et mise à jour instantanée du catalogue.
* **`CardDetailsModal.tsx` :** Consultation publique (« Cote & Historique » ou clic sur la carte) :
  * Graphique `Recharts` combinant les points de vente unitaires (`var(--accent-primary)`), la courbe de moyenne glissante sur 5 ventes (`var(--accent-average)`) et la ligne de repère d'achat personnel en mode Admin (`var(--accent-secondary)`).
  * **Tooltip verre dépoli (`.glass-tooltip dropdown-enter`) :** Fond opaque à 94 %, alignement labels à gauche / montants à droite en `font-mono tabular-nums`, pastilles de couleur (`bg-accent` / `bg-average`) et curseur vertical pointillé (`#4ade80`).
  * Historique chronologique des ventes (`SINGLE`, `LOT_WEIGHTED` badgé en `text-lot bg-lot/15`, `MANUAL_INIT`) avec lien source, état, badge « Top 5 actif » et bouton Admin de purge unitaire (déclenchant le recalcul instantané via trigger SQL).
* **`SalesValidationModal.tsx` :** Sas d'administration et moteur de cotation :
  * Validation ou rejet des annonces eBay `PENDING` avec affectation intelligente des cartes (`matched_card_ids`).
  * Saisie manuelle de ventes unitaires ou en lot.
  * **Algorithme de pondération des lots :** Répartition automatique du prix total du lot au prorata des cotes actuelles (`current_market_price`) des cartes sélectionnées, gestion d'une part optionnelle « hors-tracker / autres cartes », et surcharge manuelle possible des montants attribués avant validation.
  * Simulateur intégré de ventes de test (unitaires et lots) et bouton de déclenchement local de `/api/scrape`.

---

## 6. Journal d'Architecture & Pistes Abandonnées (Anti-Régression)

Cette section archive les pistes techniques écartées au cours du projet. **Ne jamais les réintroduire :**

1. **Aucune librairie d'animation externe (`framer-motion`, `Aceternity UI`, `Magic UI`) :** Envisagées au début de la refonte, elles ont été écartées au profit d'implémentations natives ultra-légères en CSS pur et `requestAnimationFrame` (`useCardTilt.ts`, `AnimatedCounter.tsx`, animations keyframes spring).
2. **Abandon des fonds `mesh gradient` (`mesh-drift`), grain SVG et grilles `radial-gradient` :** Les dégradés radiaux répétés créaient un effet de carrelage visible. Ils ont été définitivement remplacés par les 4 calques de masques SVG « poussière d'étoiles » avec parallaxe au scroll.
3. **Abandon des `<select>` et `<option>` HTML natifs :** Le rendu natif des menus déroulants restait incohérent selon les navigateurs malgré `color-scheme: light/dark`. Ils ont été intégralement remplacés par le composant custom `FilterSelect.tsx`.
4. **Suppression des variables `--glow-2` et `--glow-3` :** Seule `--glow-1` est conservée dans `globals.css` pour le halo des cartes.
5. **Suppression du bandeau d'introduction dans `page.tsx` et de la sous-bannière Admin :** Le header sticky et `ThemeToggle.tsx` (initialement dans `page.tsx` avec un doublon de la valeur totale du set) ont été unifiés dans `CatalogClient.tsx`, et le texte d'introduction a été retiré pour promouvoir la carte « Valeur Totale Estimée » en widget Hero.
6. **Séparation sémantique des couleurs de graphique et de lots :**
   * La courbe de moyenne glissante Recharts n'utilise plus `--accent-tertiary` (peu lisible), mais sa propre variable `--accent-average` (bleu foncé `#1e3a8a` en clair / bleu ciel en sombre).
   * Le violet est strictement réservé à la catégorie Légende (`--accent-legend`) ; les ventes en lot utilisent leur propre variable orange (`--accent-lot`).
