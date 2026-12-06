# Document d'Architecture et d'État du Projet : `poke-hgss-tracker`

Ce document constitue la référence technique absolue du projet. Il décrit l'architecture d'un outil full-stack de suivi de collection et de cotation financière ciblant **52 cartes spécifiques du JCC Pokémon** : **32 cartes Prime** et **20 moitiés de Légende** gérées indépendamment (incluant les rééditions 25 ans et 30 ans Collection Classique).

* **Statut en production :** **Déployé en production** sur `https://cartes.raphael-zakrzewski.fr` (100 % des fonctionnalités métier, BDD/RLS, synchronisation eBay FR via extension Brave MV3 52/52 cartes et refonte UI « Vitrine Organique & Pleine Largeur » livrés, testés et validés).
* **Dernier jalon livré :** **Refonte graphique complète « Vitrine Organique & Pleine Largeur »** (voir **Section 6**). Toutes les sections techniques (Sections 1 à 7) sont alignées et font foi en production.

---

## 1. Règles de Développement & Garde-fous IA (Priorité Haute)

* **Variables d'Environnement :** Ne jamais générer, lire ni commiter le fichier `.env.local`. Le projet utilise strictement `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, et `EXTENSION_API_SECRET` (token secret serveur pour l'extension Brave MV3).
* **Composants Next.js :** Maintenir une séparation stricte entre les *Server Components* et les *Client Components* (isoler les animations et l'interactivité dans les *Client Components* pour préserver le *bundle size* initial).
* **Images & Optimisation LCP (`next/image`) :** Dans la grille principale (`CardItem.tsx`), utiliser `<Image>` de `next/image` (`fill`, `sizes="(max-width: 640px) 33vw, (max-width: 1024px) 25vw, 200px"`, `preload` + `fetchPriority="high"` uniquement sur les 6 premières cartes, lazy-loading par défaut ensuite) avec `images.remotePatterns` (`assets.tcgdex.net`, `images.pokemontcg.io`) et formats `avif`/`webp` dans `next.config.ts`. Les scans locaux lourds dans `public/cards/` sont compressés en WebP (`≤ 600 px`). Les modales lourdes (`CardDetailsModal`, `GlobalMarketModal`, `SalesValidationModal`, `EditCollectionModal`, `AdminLoginModal`) sont chargées dynamiquement via `next/dynamic(..., { ssr: false })` et montées uniquement lorsqu'elles sont ouvertes.
* **Zéro couleur codée en dur :** Ne **jamais** utiliser de classes Tailwind de couleurs brutes (`slate-*`, `amber-*`, `purple-*`, `green-*`, etc.). Utiliser exclusivement les variables CSS sémantiques définies dans `src/app/globals.css` (`bg-surface`, `text-accent`, `text-prime`, `text-legend`, `text-lot`, `text-average`, `text-negative`, etc.).
* **Zéro librairie d'animation externe :** Ne **jamais** installer `framer-motion`, `Aceternity UI`, `Magic UI` ou équivalent. Toutes les transitions, animations de tiroir/sidebar, compteurs et effets 3D restent en CSS pur et `requestAnimationFrame`.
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
* **Synchronisation eBay FR :** Extension Brave / Chrome Manifest V3 (`extension/`) + filtrage/import serveur (`src/lib/ebay-filtering.ts`, `/api/extension/*`)
* **Workflow Multi-PC :** Dépôt Git configuré pour la synchronisation sans conflit entre deux postes de travail Windows.

### Infrastructure de Production & SEO
* **Hébergement :** Vercel (Serverless, déployé depuis la branche `main` GitHub, avec les 3 variables d'environnement Supabase configurées).
* **Domaine & DNS :** `cartes.raphael-zakrzewski.fr` rattaché dans Vercel, entrée DNS `CNAME` `cartes` pointant vers `cname.vercel-dns.com.`.
* **Automatisation eBay FR :** **Extension Brave / Chrome Manifest V3** (`extension/`) exécutant un scan quotidien automatique en arrière-plan (`chrome.alarms`, 1×/jour) dans un unique onglet dédié et poussant les annonces vers les routes `/api/extension/*` protégées par `EXTENSION_API_SECRET`.
* **Supabase Auth :** **Site URL** configurée sur `https://cartes.raphael-zakrzewski.fr` (Supabase Dashboard → Authentication → URL Configuration).
* **En-têtes de sécurité HTTP (`next.config.ts`) :** `poweredByHeader: false` et en-têtes globaux sur `/(.*)` : `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` restrictive, et `Content-Security-Policy` calibrée (`'unsafe-eval'` exclu en production ; `img-src` limité à `'self'`, `data:`, `blob:`, `assets.tcgdex.net`, `images.pokemontcg.io`, `https://i.ebayimg.com` ; `connect-src` limité à `'self'` et `https/wss://*.supabase.co`).
* **SEO & Indexation (`src/app/layout.tsx` & `src/app/opengraph-image.tsx`) :**
  * `metadataBase` pointant vers `https://cartes.raphael-zakrzewski.fr`, balise `<html lang="fr">`, métadonnées OpenGraph (`fr_FR`, `website`), carte Twitter (`summary_large_image`) et image dynamique `opengraph-image.tsx` (1200×630 via `next/og`).
  * Validation **Google Search Console** active via `verification.google` dans `layout.tsx` (propriété validée et indexation demandée).

---

## 3. Architecture Base de Données (Supabase) & Routes API

### Schéma PostgreSQL & Sécurité (RLS)
La sécurité est assurée par des polices **Row Level Security (RLS)** durcies (`supabase/migrations/004_security_hardening_rls.sql`) : lecture publique (`SELECT`) ouverte sur `cards`, `collection_items` et `price_history`, lecture et écriture de `pending_scraped_sales` ainsi que toutes les opérations d'écriture (`INSERT`/`UPDATE`/`DELETE`) strictement restreintes au compte administrateur unique via `lower((select auth.jwt() ->> 'email')) = lower(<admin_email>)` (aucune politique d'écriture `USING (true)` / `WITH CHECK (true)`). Le trigger `public.recalculate_card_market_price()` a son `search_path` figé à `public, pg_temp`. Les routes serveur (`/api/extension/*`, `/api/scrape`) utilisent `service_role`.

* **`cards` :** Table de référence des 52 cartes (`Prime`, `Légende Haut`, `Légende Bas`). Contient les métadonnées (nom, extension, numérotation), le lien de paire Légende (`legend_pair_id`), les requêtes de recherche pré-formatées pour eBay, la cote initiale et la cote actuelle du marché (`current_market_price`).
* **`collection_items` :** Table liée en `1:1` à `cards`. Stocke l'état de la collection personnelle (`is_owned`), le prix d'achat (`purchase_price`), la date d'acquisition, l'état de la carte (`Mint`, `Near Mint`, etc.) et les notes de provenance.
* **`price_history` :** Stocke chaque vente unitaire réussie ou pondérée (`SINGLE`, `LOT_WEIGHTED`, `MANUAL_INIT`).
* **`pending_scraped_sales` (`supabase/migrations/007_pending_sales_image_url.sql`) :** Sas de validation stockant les annonces brutes remontées par l'extension Brave eBay (statut `PENDING`, `ebay_item_id`, `matched_card_ids`, `is_lot_suspected`, `image_url` nullable validée sur `https://*.ebayimg.com`) avant validation ou rejet par l'administrateur.
* **`scraper_health` (`supabase/migrations/003_scraper_health.sql` & `005_cleanup_scraper_health_columns.sql`) :** Table singleton (`id = 'ebay'`) stockant le bilan de santé du dernier scan eBay (`status` `OK`/`CAPTCHA`/`ERREUR`, `cards_scanned`, `raw_listings_found`, `inserted_count`, `completed_at`), alimentée par l'extension Brave via `POST /api/extension/import` (`mode: 'finalize'`) et exposée en lecture par `GET /api/scrape` (RLS activé : lecture aux utilisateurs authentifiés, écriture via `service_role`).
* **Trigger SQL (`recalculate_card_market_price()`, `supabase/migrations/006_price_history_update_trigger.sql`) :** Accroché à `price_history` sur `AFTER INSERT OR UPDATE OR DELETE` (`SECURITY INVOKER`, `SET search_path = public, pg_temp`). À chaque insertion, modification inline ou suppression d'une vente, il recalcule **instantanément** la moyenne glissante arrondie à 2 décimales (`ROUND(AVG(price)::numeric, 2)`) des **5 dernières ventes** (`ORDER BY sale_date DESC, created_at DESC LIMIT 5`, fallback `initial_price`) et met à jour `current_market_price` dans `cards`.

### Routes API
* **`/api/scrape` :** Route `GET` en lecture seule exposant le dernier bilan de santé (`scraper_health`) à `SalesValidationModal.tsx`.
* **`/api/extension/cards` & `/api/extension/import` :** Routes dédiées à l'extension Brave Manifest V3, protégées par `Authorization: Bearer <EXTENSION_API_SECRET>` comparé en temps constant (`crypto.timingSafeEqual` dans `src/lib/extension-auth.ts`). `GET /api/extension/cards` retourne les 52 cartes et leurs `searchUrl` générées par `buildSearchQueryForCard()` (sans exiger le mot `Prime`). `POST /api/extension/import` traite les annonces par carte (`mode: 'card'`, filtrage métier factorisé dans `src/lib/ebay-filtering.ts`, déduplication contre `pending_scraped_sales` et `price_history`) et enregistre le bilan de santé (`mode: 'finalize'`) dans `scraper_health`. (`src/data/hgss-cards.ts` est conservé comme référence typée / fallback du catalogue.)

---

## 4. Système de Design & Variables CSS Actives (`src/app/globals.css`)

Le thème repose sur un moteur de variables CSS sémantiques basculant automatiquement entre le mode clair (`:root`, `color-scheme: light`) et le mode sombre (`.dark`, `color-scheme: dark`).

**Règle de conservation pour la refonte :** Toutes les teintes sémantiques ci-dessous sont **strictement conservées à l'identique** (modes clair et sombre). Seuls les rayons de bordure, ombres portées, opacités, séparateurs fins (*hairlines*) et espacements évoluent pour obtenir un rendu « Vitrine organique & moderne ».

### Palette Sémantique Active (Inchangée)

| Variable CSS | Utilitaire Tailwind | Rôle & Comportement (Clair / Sombre) |
| :--- | :--- | :--- |
| `--background` | `bg-background` | Fond global de l'application |
| `--foreground` | `text-foreground` | Texte principal |
| `--surface` | `bg-surface` | Panneaux, cartes et conteneurs standards |
| `--surface-glass` | *(via `.glass-panel` / `.glass-tooltip`)* | Surface verre dépoli à **94 % d'opacité** (clair et sombre) |
| `--border` | `border-border` | Bordures et séparateurs fins (*hairlines*) |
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

### Fond Dynamique « Poussière d'Étoiles » & Parallaxe (Conservé à l'identique)
* **Architecture sans `radial-gradient` :** Deux masques SVG inline en data-URI de grande taille avec cercles placés à des coordonnées pseudo-aléatoires (`mask-image` / `-webkit-mask-image`, `mask-repeat: repeat`) appliqués sur un calque coloré par `--dust-color` (vert sapin `#15803d` en clair, vert néon `#86efac` en sombre), modulé par `--dust-opacity` (`0.40` en clair / `0.28` en sombre) et `--dust-peak` (`0.92`).
* **Calques de dérive et scintillement :**
  * `body::before` (900 px, ~55 points fins) : dérive continue sur `120 s`.
  * `body::after` (1100 px, ~20 points), `html::before` (1300 px) et `html::after` (1000 px), rayons contenus entre `1,1` et `1,6 px` : fondu doux et désynchronisé (`dots-twinkle`, cycles de `4 s`, `5 s` et `6 s`).
* **Parallaxe au scroll :** Animations pilotées par le défilement (`animation-timeline: scroll(root)` sous `@supports`) déplaçant `mask-position` de `1000` à `2800 px` selon le calque, sans aucune bordure visible.
* **Accessibilité :** Toutes les animations de fond sont désactivées si `prefers-reduced-motion` est actif. Les conteneurs principaux n'ont pas de fond uni opaque afin de laisser transparaître les étoiles.
* **Mode léger CPU (`src/components/GpuModeDetector.tsx` → `html[data-low-gpu="true"]`) :** Détecte au montage côté client un rendu logiciel WebGL (`failIfMajorPerformanceCaveat: true` ou renderer `swiftshader`/`llvmpipe`/`softpipe`/`microsoft basic render driver`/`mesa offscreen`/`software`, avec libération immédiate via `WEBGL_lose_context`). Lorsque actif : désactive `backdrop-filter` avec fonds 100 % opaques (`var(--background)`) sur le header sticky, les panneaux et les modales ; masque complètement `.starfield-layer` et les halos décoratifs (`.decorative-glow` du bandeau stats, `blur-*`) ; supprime les `box-shadow` sur la grille (`.card-scan-float` passe sur `outline: 1px solid var(--border)`) et désactive les `filter` CSS sur les cartes manquantes (remplacés par une opacité simple `0.45` → `1` au survol) ; maintient `.card-tilt` strictement plat (`transform: none !important`, reflets `.card-holo` masqués et court-circuités dans `useCardTilt.ts`) ; active `content-visibility: auto` sur `.card-grid-item` et conserve un zoom plat 2D `scale(1.03)` porté par `.card-grid-item:hover` (`z-index: 10`, `content-visibility: visible`). Zéro impact lorsque le GPU est actif.

### Classes d'UI, Glassmorphism & Micro-interactions
* `.glass-panel` & `.glass-tooltip` : habillage verre dépoli appuyé sur `--surface-glass` (opacité 94 %).
* `.modal-backdrop-enter` (fondu `250 ms`), `.modal-panel-enter` (rebond spring `380 ms`), `.dropdown-enter` (`240 ms`), `.drawer-panel-enter` (`300 ms`).
* `.card-grid-item:hover`, `.card-tilt` & `.card-holo` : séparation stricte entre le zoom fluide 2D `scale(1.03)` (`160ms ease-out`, `z-index: 10`) porté par `.card-grid-item:hover`, et le tilt 3D (**16° max** + `scale(1.04)`, `z-index: 20`) + reflet spéculaire argenté (balayage diagonal doux + `mix-blend-mode: soft-light`, sans voile blanc laiteux) portés par `.card-tilt` / `.card-holo` via `useCardTilt.ts` lorsque le GPU est actif.
* `.card-scan-float` : ombre portée neutre (diffuse en mode clair, noire douce en mode sombre) + bordure neutre `1px var(--border)` ; suppression totale des bordures, anneaux, contours et lueurs vertes au survol (en mode normal comme en mode `low-gpu`).
* **Format paysage mobile (`@custom-variant mobile-landscape`) :** Déclaré dans `src/app/globals.css` sur `@media (orientation: landscape) and (max-height: 540px)` pour adapter la navbar, le bandeau stats, la grille (5 colonnes) et les modales sur smartphones en paysage (détails en **Section 6**).
* **Scrollbar personnalisée (`::-webkit-scrollbar` + `@supports not selector(::-webkit-scrollbar)`) :** Barre de défilement de `12px` avec variables dédiées `--scrollbar-thumb` (contrastée en clair et en sombre) et `--scrollbar-track` (transparente), poignée passant sur `var(--accent-primary)` au survol ; `scrollbar-width: auto` et `scrollbar-color: var(--scrollbar-thumb) transparent` isolés dans `@supports not selector(::-webkit-scrollbar)` pour éviter le conflit Chromium 121+.
* **Filtres sidebar :** Catégorie en 3 lignes (`Toutes` pleine largeur, `Prime`/`Légende`, `Moitié Haut`/`Moitié Bas`) et Possession en 2 lignes (`Toutes` pleine largeur, `Possédées`/`Manquantes`), sans compteurs numériques entre parenthèses. Boutons neutres au repos (bordure `border-border/70`, icône colorée), bordure sémantique au survol et fond plein lorsqu'actifs (`Moitié Haut` en `accent-tertiary` teal, `Moitié Bas` en `accent-secondary` vert-lime ; le violet `legend` reste exclusif au bouton `Légende`).
* Retours tactiles `active:scale-[0.97]` / `active:scale-[0.98]` généralisés sur l'ensemble des boutons interactifs.

---

## 5. Fonctionnalités Livrées en Production (Socle Existant)

### 5.1 Synchronisation eBay FR & Alimentation des Cotes (Figé)

#### Synchronisation eBay FR via Extension Brave MV3 (`extension/` + `src/lib/ebay-filtering.ts`)
* **Architecture :** Extension Manifest V3 (`extension/manifest.json`, `background.js`, `popup.html/css/js`) ignorant le build Next.js (`tsconfig.json` & `eslint.config.mjs`). Utilise `chrome.alarms` (toutes les 30 min + `onStartup`) pour lancer un scan complet 1×/jour si `lastScanDate !== aujourd'hui`, dans un unique onglet en arrière-plan avec pause aléatoire de `3000` à `5500 ms` entre chaque carte.
* **Extraction DOM, miniatures & gestion Captcha :** Injection `chrome.scripting.executeScript` compatible avec `.s-card` (layout eBay actuel) et `.s-item` (fallback), extrayant également l'URL de la miniature (`data-src`, `data-defer-load`, `src`, `currentSrc`, filtrée sur `https://` valide hors placeholders) sanitisée côté API sur `https://*.ebayimg.com` (`sanitizeEbayImageUrl`). En cas de page de blocage/captcha eBay, le scan se met en pause (`paused_captcha`), laisse l'onglet ouvert avec un badge rouge `!` et permet de reprendre exactement à la carte en cours depuis la popup.
* **Filtrage anti-pollution strict (`src/lib/ebay-filtering.ts`) :** Exclusion automatique des cartes gradées (`PCA`, `PSA`, `BGS`, `CGC`, etc.), des langues étrangères (`US`, `EN`, `JAP`, etc.), des mauvais états (`Poor`, `Played`, `HP`, `MP`, `Damaged`) et des faux produits/accessoires (`Proxy`, `Custom`, `Vide`). Requêtes Prime construites sans exiger le mot `Prime` (`buildSearchQueryForCard`).
* **Cloisonnement des rééditions 25 ans & 30 ans :** Séparation stricte de Donphan 25 ans (`cel25c-107`) par rapport à l'original HGSS (`hgss1-107`), et des rééditions 30 ans (`cel30c-94`, `cel30c-99`, `cel30c-100`) par rapport aux cartes originales du bloc Triomphe (`hgss4-94`, `hgss4-99`, `hgss4-100`).
* **Détection des Duos Légende, Lots & Déduplication :** Identification automatique des paires complètes (`[card.id, card.legend_pair_id]`) et des lots multi-cartes (`is_lot_suspected`), déduplication contre `pending_scraped_sales` et `price_history`, puis insertion au statut `PENDING`.

---

### 5.2 Logique Métier Frontend & Composants Existants (En Production)

Toute la logique métier suivante est déjà opérationnelle en production et **doit être intégralement préservée** lors de la refonte visuelle décrite en Section 6 :

* **Compteurs animés (`src/components/AnimatedCounter.tsx`) :** Composant maison sans dépendance basé sur `requestAnimationFrame` (délai initial `250 ms`, courbe *ease-out cubic* sur `1700 ms`, respect de `prefers-reduced-motion`). Formatage monétaire français via `Intl.NumberFormat('fr-FR')` (`1 234,50 €`), police `font-mono tabular-nums` + calque fantôme (`inline-grid` avec valeur finale invisible) pour empêcher tout tremblement horizontal.
* **Filtrage, Tri en temps réel & Synchronisation URL (`CatalogClient.tsx` & `FilterSelect.tsx`) :** Recherche textuelle (`q`), catégorie (`cat` : `Prime`, `Légende`, `Moitié Haut`, `Moitié Bas`), possession (`owned`), extension (`ext`, avec affichage de la cote et du ratio de possession `possédées/total`), indicateur cliquable « Dernière prise » au-dessus de la grille lorsqu'au moins une carte possède une `purchase_date`, et tri dynamique (`sort` : ordre du set, dernières acquisitions, prix, dernière vente, alphabétique). Les filtres actifs sont initialisés depuis `window.location.search` avec validation et synchronisés silencieusement via `window.history.replaceState` (omission automatique des valeurs par défaut pour garder `/` propre). `FilterSelect.tsx` gère l'état ouvert/fermé, liste `ul`/`li`, survol `bg-accent`, fermeture au clic extérieur et navigation complète au clavier (`↑`, `↓`, `Entrée`, `Échap`).
* **Affichage résilient & Effet Physique 3D (`CardItem.tsx` & `src/hooks/useCardTilt.ts`) :**
  * `CardItem.tsx` utilise `next/image` (`<Image fill>` avec `sizes` responsives, `preload` + `fetchPriority="high"` sur les 6 premières cartes) et s'appuie sur `getCardImageFallbackChain()` dans `src/lib/card-images.ts` (priorité aux scans VF locaux WebP/PNG de `public/cards/`, sinon CDN HD **TCGdex (VF)** → **TCGdex (EN)** → **images.pokemontcg.io**). `CardDetailsModal.tsx` conserve `<img>` + `handleCardImageError` pour l'affichage pivoté du Duo Légende.
  * Hook `useCardTilt.ts` (Pointer Events / Touch Events + `requestAnimationFrame`) pilotant `--rx`, `--ry`, `--mx`, `--my`, `--hover` et `data-active` / `data-touch-active` sans re-render React : inclinaison max **16°** (`scale(1.04)`) + reflet **argenté sobre** (balayage blanc diagonal + halo spéculaire doux, sans irisation arc-en-ciel), **strictement identique sur toutes les cartes**, désactivé avec `prefers-reduced-motion`. Deux modes tactiles : `hold` dans la grille (`CardItem.tsx`, appui maintenu 200 ms avant d'activer `data-touch-active`, annulation immédiate si mouvement > 8 px pour un scroll natif sans lag, blocage du scroll via `touchmove` `{ passive: false }` pendant l'inspection, suppression du `click` résiduel et du menu contextuel) et `immediate` sur la carte dans `CardDetailsModal.tsx` (`touch-action: none` uniquement sur le conteneur de la carte + `data-touch-tilt="true"`, capture de pointeur, mise en cache de `getBoundingClientRect()` au `onPointerDown` et synchronisation `requestAnimationFrame`). Les handlers restent attachés au conteneur fixe du visuel ; seul le calque interne pivote.
* **Logique financière (`DashboardStats.tsx`) :** Calcul de la valeur marchande du Master Set (52 cartes), de la valeur de la collection personnelle, du coût investi et du PNL latent en € et % (calculés strictement sur les cartes possédées ayant un `purchase_price` renseigné), ainsi que les 3 progressions (Globale, Prime, Légende). L'ensemble de ce tableau de bord est désormais visible en **mode Public (lecture seule)** comme en **mode Admin** (`collection_items` chargé côté serveur dans `src/app/page.tsx` via `getServiceSupabase()` en lecture seule).
* **Les 5 Modales Métier (logique inchangée + évolution globale) :**
  * `AdminLoginModal.tsx` : authentification Supabase Auth.
  * `EditCollectionModal.tsx` : édition d'une carte (`is_owned`, prix et date d'achat, état, notes) avec calcul en direct du PNL latent et mise à jour instantanée du catalogue (strictement réservée à `isAdmin === true`).
  * `CardDetailsModal.tsx` : consultation publique complète (incluant badge « Possédée », prix d'achat, PNL, état et date d'acquisition en lecture seule) avec verrouillage du scroll en arrière-plan (`overflow: hidden` + `overscrollBehavior: none` + `overscroll-contain`), **indicateur de fiabilité de la cote** sous le prix estimé (`Basé sur N vente(s) validée(s) · dernière le JJ/MM/AAAA` ou `Aucune vente validée enregistrée`), **raccourcis de chasse externes** (`eBay En cours`, `eBay Vendues`, `Cardmarket` via `encodeURIComponent`, accessibles en Public et Admin), **aperçu du duo Légende assemblé** (`Voir le duo assemblé` / `Vue individuelle` empilant `Haut` + `Bas` bord à bord avec atténuation `opacity-50 grayscale-[40%]` et badge `Manquante` sur les moitiés absentes, et bascule directe vers la fiche partenaire), graphique `Recharts` (ventes unitaires en `var(--accent-primary)`, moyenne glissante 5 ventes en `var(--accent-average)`, repère d'achat en `var(--accent-secondary)`), `.glass-tooltip dropdown-enter` bornée au graphique sur Desktop (`allowEscapeViewBox={{ x: false, y: false }}`, opacité 94 %, `font-mono tabular-nums`, pastilles `bg-accent` / `bg-average`), **bandeau d'inspection mobile (`< sm` & paysage mobile) synchronisé en temps réel au glissement tactile (`touchmove`)** via le composant pont `CardDetailsTooltipBridge` passé à `<Tooltip content={...} />`, **micro-légende compacte sur 1 ligne (`Vente` / `Moyenne`) sur Desktop comme sur Mobile** (sans sous-titres explicatifs superflus), historique chronologique (`SINGLE`, `LOT_WEIGHTED` en `text-lot bg-lot/15`, `MANUAL_INIT`, badge « Top 5 actif ») et actions d'écriture / **édition inline des ventes validées** (`Pencil` → titre, prix, date via `DatePicker`, état et plateforme via `FilterSelect`, déclenchant `UPDATE` + trigger SQL + invalidation du cache `GlobalMarketModal`) / suppression strictement réservées à l'Admin (`isAdmin === true`).
  * `GlobalMarketModal.tsx` (`src/lib/globalHistory.ts`) : modale publique d'évolution de la valeur globale du Master Set accessible depuis le bouton « Évolution » du bloc Hero de `DashboardStats.tsx`, chargée à la demande via `next/dynamic(..., { ssr: false })`. Récupère `price_history` uniquement à l'ouverture (avec cache client invalidé lors des ajouts/éditions/suppressions de ventes) et reconstruit la série temporelle journalière en **centimes entiers** (`avgCentsRoundHalfUp`, tri secondaire `created_at` par timestamp) reproduisant exactement `ROUND(AVG(price)::numeric, 2)` du trigger SQL `recalculate_card_market_price()` au centime près avec `DashboardStats.tsx`. Affiche la **date de fraîcheur des cotes en lecture publique** (`Dernière vente validée le JJ/MM/AAAA` dans l'en-tête), filtres de période (`3M` / `6M` / `Tout`), sélecteur de vue (`Master Set (52)`, `Prime (32)`, `Légende (20)`, `Ma collection`), micro-légende compacte sur 1 ligne (Desktop et Mobile), infobulle `.glass-tooltip` sur Desktop, **bandeau d'inspection fixe sur Mobile (`< sm` & paysage mobile) synchronisé au glissement tactile (`touchmove`)** via `GlobalMarketTooltipBridge`, et compatibilité `data-low-gpu="true"`.
  * `SalesValidationModal.tsx` : modale élargie sur Desktop (`lg:w-[95vw] max-w-[1440px] lg:max-h-[min(80vh,760px)]`) pour la validation/rejet des annonces eBay `PENDING` (`matched_card_ids`), saisie manuelle unitaire ou lot, **algorithme de pondération des lots** au prorata des `current_market_price` avec part optionnelle « hors-tracker / autres cartes » et surcharges manuelles, tri chronologique / par carte, bandeau de statut eBay compact sur 1 ligne (`GET /api/scrape` → `scraper_health`), **badge d'alerte d'écart de cote (`>= 35 %`)** (`+X %` en `text-negative bg-negative/15`, `-Y %` en `text-accent bg-accent/15`) dans la liste de gauche et l'en-tête du Bloc 1, et **aperçu miniature eBay (`image_url`)** en vignette dans la liste et en aperçu cliquable compact dans le Bloc 1 ouvrant une **lightbox plein écran** (`s-l1600` → `s-l800` → URL d'origine, fermeture `Escape` dédiée) (strictement réservée à `isAdmin === true`). **Mobile (`< lg` / `< sm`) :** navigation en **2 vues** (Vue Liste → Vue Édition avec bouton retour) supprimant tout double scroll, en-tête compact, suppression des textes explicatifs longs sur Desktop comme sur Mobile et barre d'actions sticky en bas (`Rejeter` / `Valider`).

---

## 6. Architecture UI/UX Active : « Vitrine Organique & Pleine Largeur »

> **Statut : IMPLÉMENTÉ & LIVRÉ.** Cette section décrit l'architecture UI/UX active sur les composants clients, ayant remplacé l'ancien layout centré à cartes rectangulaires bordées.

### 6.1 Direction Artistique & Vraie Pleine Largeur
* **Vraie pleine largeur (1080p & 1440p sans bandes vides) :** Suppression des plafonds `max-w-*` sur la Navbar, `DashboardStats` et le conteneur principal (`page.tsx` et `CatalogClient.tsx`) au profit de `w-full max-w-none` avec des marges latérales proportionnées (`px-4 sm:px-6 lg:px-8 xl:px-10`).
* **Style « Vitrine organique & moderne » :** Hiérarchie visuelle construite par la typographie, l'espace négatif, des séparateurs fins (*hairlines* en `border-border/60`), des halos lumineux subtils et un glassmorphism aérien laissant vivre le fond « poussière d'étoiles ».
* **Palette strictement préservée :** Conservation à l'identique de toutes les teintes sémantiques de `src/app/globals.css` (modes clair et sombre).

### 6.2 Layout : Navbar + Sidebar Sticky Rétractable + Drawer Mobile (`CatalogClient.tsx` & `page.tsx`)
* **Navbar sticky pleine largeur :** Barre supérieure épurée en `backdrop-blur-xl` (`w-full max-w-none`, compactée en `h-12` sans sous-titre sous `mobile-landscape`), avec le logo/titre à gauche et les contrôles Administrateur (`Connexion Admin`, `Sas de Validation & Cotes` avec compteur `PENDING`, `Déconnexion`) + `ThemeToggle.tsx` à droite.
* **Sidebar verticale sticky centrée à gauche (Desktop) :**
  * **Centrage vertical dynamique au scroll :** Positionnement `sticky self-start` sur `<aside>` (`items-start` sur le conteneur flex parent, `overflow-x-clip` sur `body` / `main`) combiné à un `ResizeObserver` léger mesurant `offsetHeight` pour appliquer `top: max(5.25rem, calc(50vh - ${height / 2}px))`. La sidebar reste centrée verticalement en 1080p comme en 1440p sans `translateY` négatif et sans jamais chevaucher le tableau de bord ni la Navbar.
  * **Boutons filtres épurés :** Catégorie en 3 lignes (`Toutes`, `Prime`/`Légende`, `Moitié Haut`/`Moitié Bas`) et Possession en 2 lignes (`Toutes`, `Possédées`/`Manquantes`), sans compteurs numériques, avec bordure neutre au repos, bordure sémantique au survol et fond plein lorsqu'actifs (`Moitié Haut` en `accent-tertiary`, `Moitié Bas` en `accent-secondary`, `Légende` en `legend`).
* **Point de contrôle unique pour le repli & Couloir dédié sans chevauchement (Desktop) :**
  * Rail extérieur transparent toute hauteur sur le bord droit du panneau (`absolute inset-y-4 -right-4 w-4`) contenant une poignée verticale fine (`w-[3px] h-[45%]` → `group-hover:h-[80%] group-hover:bg-accent`) sans `overflow-hidden` sur le panneau ouvert afin de ne jamais couper `FilterSelect`.
  * `<aside>` reste monté sur Desktop avec une transition fluide `transition-[width,margin,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]` (panneau interne `w-76 xl:w-80` + léger `translate-x`, retour à `overflow-visible` en fin de transition, et `ResizeObserver` de la galerie debouncé à `120 ms`).
  * Une fois repliée, un couloir gauche dédié (`lg:pl-9`) dégage la grille et centre horizontalement la **languette verticale « Filtres »** (`.glass-panel`, `fixed lg:left-[34px] xl:left-[38px] top-1/2 -translate-y-1/2 -translate-x-1/2 z-30`, avec badge numérique si `activeFiltersCount > 0`) sans jamais chevaucher les titres d'extensions ni la première colonne de cartes.
* **Mobile / Tablette (`< lg`) :** La sidebar bascule automatiquement en **tiroir coulissant (drawer)** en verre dépoli (`.drawer-panel-enter`), ouvert via un **bouton rond flottant `.glass-panel` en bas à gauche** (`fixed bottom-5 left-4 z-30`, icône Filtres + pastille numérique si `activeFiltersCount > 0`), symétrique au bouton « Retour en haut » (`↑`) en bas à droite (`bottom-5 right-4`, centré en bas sur `md:` et plus). Fermeture du drawer par bouton `X`, clic sur le backdrop ou touche `Escape`.

### 6.3 Tableau de Bord Organique & Sous-totaux Prime / Légende (`DashboardStats.tsx`)
* **Suppression des boîtes lourdes :** Bandeau supérieur organique pleine largeur (`w-full max-w-none`, paddings allégés `md:py-5`) structuré par des **séparateurs verticaux fins (*hairlines*)** et de légers halos d'ambiance.
* **Bloc Hero « Valeur Totale Estimée · Master Set » :**
  * Chiffre principal grand format animé via `AnimatedCounter` + bouton « Évolution » ouvrant `GlobalMarketModal`.
  * Accompagné juste en dessous des **deux sous-totaux séparés et colorés** `Prime : X,XX €` (`text-prime`) et `Légende : Y,YY €` (`text-legend`), sans compteurs numériques entre parenthèses.
* **KPIs Collection & PNL (Public & Admin) :**
  * 4 colonnes équilibrées sur 2 lignes de hauteur uniforme (« Valeur Totale Estimée », « Valeur de ma Collection », « Coût Total Investi », « PNL Latent »), sans lignes de pied redondantes, avec sous-lignes discrètes `Prime : X,XX € · Légende : Y,YY €` sous « Valeur de ma Collection » et « Coût Total Investi ».
* **Jauges Master Set (Public & Admin) :** Bande horizontale légère regroupant les 3 barres de progression fines et lumineuses : **Progression Globale** (`accent`, accompagnée sur la même ligne du montant restant `· Reste X XXX,XX €` masqué si `0 €`), **Cartes Prime** (`prime`) et **Moitiés Légende** (`legend`).
* **Ergonomie & Compacité Mobile (`< md`) et Paysage mobile (`mobile-landscape`) :**
  * **Bandeau marché compact « 1 + 2 » (Public & Admin) :** Ligne 1 pleine largeur (`Valeur Totale · Master Set` + moyenne par carte) suivie d'une Ligne 2 en `grid-cols-2` (`Prime` à gauche, `Légende` à droite).
  * **Accordéon dépliable (`Ma collection & PNL (X / 52)`) sur `< md` et `mobile-landscape` (Public & Admin) :** Déplie en douceur via grille CSS (`grid-rows-[0fr]` → `grid-rows-[1fr]`, `duration-300 ease-out`) les KPIs (`Ma Collection`, `Coût Investi`, `PNL Latent`) et les 3 barres de progression (incluant `· Reste X XXX,XX €` sur la jauge Globale). Toujours déplié sur `md:` et plus (hors `mobile-landscape`).

### 6.4 Galerie de Cartes « Vitrine » (`CardItem.tsx` & `CatalogClient.tsx`)
* **En-têtes d'extension & Coût restant (`CatalogClient.tsx`) :** En vue globale comme lorsqu'une extension précise est filtrée, chaque section affiche `EXTENSION  X/Y · Reste Z,ZZ €` suivi d'un *hairline* (la mention `· Reste` est masquée si toutes les cartes de l'extension sont possédées).
* **Grille 3 colonnes sur Mobile (`< sm`), Densité Desktop 6 colonnes (`5 | 6 | 7 | 8`) & Plafonnement Responsive Dynamique :**
  * **Mobile (`< sm`) & Paysage mobile (`mobile-landscape`) :** Grille fixée à **3 colonnes** en portrait (`grid-cols-3`) et **5 colonnes** en paysage mobile (`mobile-landscape:grid-cols-5`) avec marges et gouttières équilibrées (`px-3 sm:px-6`, `gap-x-2.5 gap-y-4 sm:gap-x-6 sm:gap-y-7`, `mobile-landscape:gap-x-3 mobile-landscape:gap-y-4`). Pied de carte mobile compact : Ligne 1 = nom nettoyé via `getGridDisplayName` + pastille `↑`/`↓` pour les Légendes, Ligne 2 = prix à gauche + bouton rapide `+` / `✓` (Admin) ou icône lecture seule « Possédée » (Public) à droite.
  * **Desktop (`sm:` et plus) :** Affichage par défaut à **6 cartes par ligne** (`lg:gap-x-7 lg:gap-y-8 xl:gap-x-8 xl:gap-y-9`) avec plafonnement dynamique (`ResizeObserver`, `>= 180 px`/carte) et sélecteur `5 | 6 | 7 | 8` persisté dans `localStorage`.
* **Cartes flottantes sans contour vert & séparation Zoom / Tilt 3D (`.card-scan-float`, `.card-grid-item`, `.card-tilt`) :**
  * Scans Pokémon flottant librement au-dessus du fond étoilé avec ombre portée neutre et bordure neutre `var(--border)` (**zéro bordure/lueur verte au survol**).
  * **Séparation Zoom / Tilt 3D :** `.card-grid-item:hover` gère le zoom fluide `scale(1.03)` (`160ms ease-out`, `z-index: 10`), tandis que `.card-tilt` conserve le tilt 3D et le reflet argenté pilotés par `useCardTilt.ts` lorsque le GPU est actif (`z-index: 20`).
* **Pied de carte épuré & Indicateur de tendance de prix (`CardItem.tsx`) :**
  * **Nom raccourci dans la grille uniquement (`getGridDisplayName`) :** retire `Légende` et toute mention entre parenthèses (`(Haut)`, `(Bas)`, `(Promo 25 ans)`, `(Reprint 25 ans)`, `(Reprint 30 ans)`, `(Haut - 30 ans)`, etc.) sans modifier le nom complet dans `CardDetailsModal.tsx` ni en BDD.
  * **Badge catégorie icône seule & numéro épuré :** `Sparkles` (`text-prime`) pour Prime ; `BookOpen` (`text-legend`) + `↑` (`text-accent-tertiary`) / `↓` (`text-accent-secondary`) espacés (`gap-1`) pour les moitiés Légende, sans textes `"Prime"` / `"Légende"`. Affichage du numéro seul (`whitespace-nowrap`), sans nom d'extension ni icône graphique redondante.
  * **Indicateur de tendance de prix :** Flèche discrète à côté de la cote (`TrendingUp` en `text-accent` si hausse, `TrendingDown` en `text-negative` si baisse, masquée si stable ou `< 2` entrées dans `price_history`).
* **Lecture Possédées vs Manquantes & Séparation Lecture Publique / Écriture Admin :**
  * **Mode Public (`isAdmin === false`) — Lecture seule complète :** L'état de possession est visible sur toute l'interface (atténuation subtile des cartes manquantes `opacity-80 saturate-[0.80]` avec retour à pleine netteté au survol, indicateur lecture seule « Possédée », ligne Prix d'achat & PNL sur Desktop, infos d'achat dans `CardDetailsModal` et filtre « Possession » `Toutes` / `Possédées` / `Manquantes` actif dans la sidebar/tiroir). Aucune action d'écriture n'est accessible ou montée.
  * **Mode Admin (`isAdmin === true`) :** Ajoute exclusivement les contrôles de mutation : bouton `+` / `✓` d'ajout/édition rapide sur chaque carte, bouton `Sas` dans le header, modales `EditCollectionModal` et `SalesValidationModal`, et ajout/suppression de ventes dans `CardDetailsModal`, tout en **conservant exactement le même tilt 3D et le même reflet argenté uniforme** pilotés par `useCardTilt.ts`.

### 6.5 Harmonisation des Modales, Calendrier Custom (`DatePicker.tsx`) & Scrollbar
* `CardDetailsModal.tsx`, `GlobalMarketModal.tsx`, `SalesValidationModal.tsx`, `EditCollectionModal.tsx` et `AdminLoginModal.tsx` alignées sur le langage visuel organique : bordures adoucies (*hairlines* `border-border/60`), rayons `rounded-3xl`, miniatures flottantes `.card-scan-float`, espacements internes aérés et glassmorphism cohérent en modes clair et sombre.
* **Adaptations paysage mobile (`mobile-landscape`) des modales :** `CardDetailsModal.tsx` passe en scroll unique avec barre supérieure fine, en-tête horizontal compact (miniature à gauche, cote, évolution et liens externes à droite) et graphique `h-40` ; `GlobalMarketModal.tsx` compacte ses marges, masque les textes longs au profit de la micro-légende + bandeau d'inspection et réduit le graphique à `h-44` ; `SalesValidationModal.tsx` ajuste sa hauteur (`h-[96dvh]`), réduit les paddings, masque les textes explicatifs longs et compacte le champ hors-tracker sur 1 ligne.
* **Calendrier custom sans dépendance (`src/components/DatePicker.tsx`) :** Remplace tous les `<input type="date">` natifs dans `EditCollectionModal.tsx` et `SalesValidationModal.tsx`. Popover `.glass-panel dropdown-enter` avec grille mensuelle en français (`lu ma me je ve sa di`), navigation par mois et sélecteur rapide d'année, affichage `JJ/MM/AAAA` tout en conservant le format ISO `YYYY-MM-DD` pour Supabase, boutons « Effacer » et « Aujourd'hui », fermeture au clic extérieur et via `Escape`.
* **Scrollbar personnalisée (`src/app/globals.css`) :** Barre de défilement de `12px` (voir Section 4) avec piste transparente (`--scrollbar-track`) et poignée arrondie (`--scrollbar-thumb`) passant sur `var(--accent-primary)` au survol, avec fallback Firefox isolé dans `@supports not selector(::-webkit-scrollbar)`.
* **Zéro régression :** Préservation intégrale des graphiques `Recharts`, `.glass-tooltip`, de la fermeture au backdrop / `Escape`, de la purge Admin, du simulateur de ventes et de l'algorithme de pondération des lots.

---

## 7. Journal d'Architecture & Pistes Abandonnées (Anti-Régression)

Cette section archive les pistes techniques écartées au cours du projet. **Ne jamais les réintroduire :**

1. **Aucune librairie d'animation externe (`framer-motion`, `Aceternity UI`, `Magic UI`) :** Écartées au profit d'implémentations natives ultra-légères en CSS pur et `requestAnimationFrame` (`useCardTilt.ts`, `AnimatedCounter.tsx`, animations keyframes spring).
2. **Abandon des fonds `mesh gradient` (`mesh-drift`), grain SVG et grilles `radial-gradient` :** Les dégradés radiaux répétés créaient un effet de carrelage visible. Ils ont été définitivement remplacés par les 4 calques de masques SVG « poussière d'étoiles » avec parallaxe au scroll.
3. **Abandon total des `<select>`, `<option>` et `<input type="date">` HTML natifs :** Le rendu natif des menus déroulants et des sélecteurs de date restait incohérent selon les navigateurs malgré `color-scheme: light/dark`. Aucun `<select>` natif ne subsiste dans le projet : ils ont tous été remplacés (y compris dans `SalesValidationModal.tsx`) par les composants custom sans dépendance `FilterSelect.tsx` (avec support des en-têtes de groupe et découpe `overflow-hidden` confinant la scrollbar) et `DatePicker.tsx`.
4. **Suppression des variables `--glow-2` et `--glow-3` :** Seule `--glow-1` est conservée dans `globals.css` pour le halo des cartes.
5. **Suppression du bandeau d'introduction dans `page.tsx` et de la sous-bannière Admin :** Le header sticky et `ThemeToggle.tsx` (initialement dans `page.tsx` avec un doublon de la valeur totale du set) ont été unifiés dans `CatalogClient.tsx`, et le texte d'introduction a été retiré pour promouvoir la carte « Valeur Totale Estimée » en widget Hero.
6. **Séparation sémantique des couleurs de graphique et de lots :**
   * La courbe de moyenne glissante Recharts n'utilise plus `--accent-tertiary` (peu lisible), mais sa propre variable `--accent-average` (bleu foncé `#1e3a8a` en clair / bleu ciel en sombre).
   * Le violet est strictement réservé à la catégorie Légende (`--accent-legend`) ; les ventes en lot utilisent leur propre variable orange (`--accent-lot`).
7. **Suppression définitive de l'ancien workflow GitHub Actions et abandon des bordures vertes au survol :** L'ancien workflow GitHub Actions de scraping eBay ainsi que ses secrets ont été supprimés au profit à 100 % de l'extension Brave MV3 ; les bordures, anneaux et contours verts au survol des cartes ont été définitivement abandonnés au profit d'une bordure neutre `var(--border)` et d'un zoom fluide sur `.card-grid-item:hover`.
8. **Abandon du script de seed Cardmarket (`scripts/reset-and-seed-cardmarket.ts`), de `/api/seed` et des dépendances `playwright` / `tsx` / `dotenv` :** Le catalogue des 52 cartes étant figé et alimenté en continu par l'extension Brave MV3 et le sas de validation, le script Playwright de seed Cardmarket, la route `/api/seed` ainsi que leurs dépendances de développement (`playwright`, `tsx`, `dotenv`) ont été définitivement supprimés.