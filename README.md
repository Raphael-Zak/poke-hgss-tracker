# PokéHGSS Tracker

**Application Full-Stack & PWA de suivi de cotes, de marché et de portefeuille pour le bloc Pokémon HeartGold & SoulSilver (HGSS).**

[![CI](https://github.com/Raphael-Zak/poke-hgss-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/Raphael-Zak/poke-hgss-tracker/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-16.4-000000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL_%2B_RLS-3ECF8E?logo=supabase&logoColor=white)

🔗 **Production :** [https://cartes.raphael-zakrzewski.fr](https://cartes.raphael-zakrzewski.fr)

---

## Aperçu visuel

| Desktop | Mobile (PWA) |
| :---: | :---: |
| ![Aperçu Desktop](docs/screenshots/desktop.png) | ![Aperçu Mobile](docs/screenshots/mobile.png) |

---

## Fonctionnalités clés

- **Tableau de bord financier temps réel** : valorisation du Master Set (52 cartes), valeur de la collection personnelle, coût investi, PNL latent (€ et %, ventilés Prime / Légende), prix moyen par carte et jauges de progression.
- **Historique de marché & moyenne glissante** : courbes d'évolution globale (`Master Set`, `Prime`, `Légende`, `Ma collection`) et par carte, adossées à une moyenne glissante sur les **5 ventes les plus récentes** recalculée automatiquement en base par trigger PostgreSQL.
- **Sas de validation & pondération de lots** : ingestion quotidienne des ventes eBay FR via une extension navigateur Manifest V3, filtrage anti-pollution côté API, déduplication et répartition proportionnelle du prix des lots multi-cartes (avec part optionnelle « cartes hors-tracker » et surcharges manuelles).
- **Catalogue spécialisé 52 cartes** : suivi des **32 cartes Prime** et **20 moitiés Légende** (gérées indépendamment avec rééditions 25 ans / 30 ans cloisonnées), vue Duo Légende assemblé, lightbox plein écran et filtrage/tri synchronisés dans l'URL.
- **PWA responsive & thèmes synchronisés** : application installable (manifeste natif + icônes générées via `next/og`), mode clair/sombre (`next-themes`), détection automatique du rendu logiciel WebGL (`low-gpu`) et lecture publique complète avec écriture réservée à l'administrateur.

---

## Architecture globale

```mermaid
flowchart LR
    EXT["Extension Brave / Chrome (Manifest V3)"]
    API["API Next.js sur Vercel (/api/extension/* & /api/scrape)"]
    SAS["Sas de validation Admin (SalesValidationModal)"]
    DB["Supabase (PostgreSQL + Auth + RLS + Trigger)"]
    PWA["Client PWA Next.js App Router (Public & Admin)"]

    EXT -- "GET /api/extension/cards (Bearer secret)" --> API
    EXT -- "POST /api/extension/import (annonces filtrées + santé)" --> API
    API -- "service_role : INSERT pending_scraped_sales & scraper_health" --> DB
    DB -- "SELECT PENDING + état du dernier scan" --> SAS
    SAS -- "Admin authentifié : pondération & INSERT price_history" --> DB
    DB -- "Trigger : recalcul moyenne glissante 5 ventes" --> DB
    DB -- "SSR / lecture publique (cards, collection_items, price_history)" --> PWA
```

---

## Modèle de données

```mermaid
erDiagram
    cards {
        text id PK
        text name
        text category
        text legend_half
        text legend_pair_id FK
        text set_name
        text set_code
        text card_number
        numeric initial_price
        numeric current_market_price
        integer sort_order
    }

    collection_items {
        text card_id PK,FK
        boolean is_owned
        numeric purchase_price
        date purchase_date
        text condition
        text source_notes
        timestamptz updated_at
    }

    price_history {
        uuid id PK
        text card_id FK
        numeric price
        date sale_date
        text sale_type
        text platform
        text condition_detected
        text source_title
        text source_url
        numeric lot_total_price
        timestamptz created_at
    }

    pending_scraped_sales {
        uuid id PK
        text ebay_item_id UK
        text title
        numeric total_price
        date sale_date
        text condition_label
        text item_url
        text image_url
        boolean is_lot_suspected
        text matched_card_ids "text[]"
        text status
        timestamptz created_at
    }

    scraper_health {
        text id PK
        text status
        integer cards_scanned
        integer raw_listings_found
        integer inserted_count
        timestamptz completed_at
    }

    cards ||--o| collection_items : "1:1 etat collection"
    cards ||--o{ price_history : "historique des ventes"
    cards |o--o| cards : "paire Legende"
    pending_scraped_sales }o..o{ cards : "matched_card_ids"
```

---

## Choix techniques & défis résolus

- **Sas de validation humain plutôt que scraping aveugle** : les annonces eBay du bloc HGSS mélangent cartes gradées, langues étrangères, mauvais états et lots hétérogènes. Un filtrage serveur strict (`src/lib/ebay-filtering.ts`) élimine le bruit en amont, puis chaque vente passe par un Sas (`pending_scraped_sales`) avec alerte d'écart de cote (`≥ 35 %`) et aperçu photo avant d'alimenter `price_history` et le trigger SQL de cotation.
- **Pondération dynamique des lots & tests unitaires** : la répartition d'un lot multi-cartes au prorata des cotes actuelles (avec gestion des cartes « hors-tracker », des cartes sans cote et des surcharges manuelles), la moyenne glissante en centimes entiers (alignée au centime sur `ROUND(AVG(price)::numeric, 2)` de PostgreSQL) et les calculs de portefeuille/PNL sont isolés dans un module pur (`src/lib/calculations.ts`) couvert par **Vitest** (`src/lib/__tests__/calculations.test.ts`).
- **Sécurité PostgreSQL par Row Level Security (RLS)** : lecture publique ouverte sur les données de marché et la vitrine, tandis que toutes les mutations (`INSERT` / `UPDATE` / `DELETE`) et la lecture du Sas sont verrouillées au compte administrateur unique via JWT Supabase Auth. Les routes de l'extension vérifient le secret en temps constant (`crypto.timingSafeEqual`).
- **Performance, résilience & qualité continue** : modales lourdes chargées à la demande (`next/dynamic` sans SSR), images optimisées (`next/image` + chaîne de fallback multi-CDN), mode dégradé automatique sans GPU (`low-gpu`), zéro dépendance d'animation externe et pipeline CI GitHub Actions exécutant lint, typecheck, tests unitaires et build sur chaque push / PR vers `main`.

---

## Stack technique & Lancement en local

### Stack

| Couche | Technologies |
| :--- | :--- |
| **Framework & UI** | Next.js `16.4.6` (App Router), React `19.3.0`, TypeScript `^5`, Tailwind CSS `^4`, Lucide React, Recharts `^3.10`, `next-themes` |
| **Base de données & Auth** | Supabase (`@supabase/supabase-js ^2.118`), PostgreSQL + RLS + triggers PL/pgSQL |
| **Ingestion marché** | Extension Brave / Chrome Manifest V3 (`extension/`) + routes API Next.js |
| **Qualité & CI** | Vitest `^3`, ESLint `^9` (`eslint-config-next`), GitHub Actions (Node.js 20), hébergement Vercel |

### Lancement en local

```bash
# 1. Cloner le dépôt
git clone https://github.com/Raphael-Zak/poke-hgss-tracker.git
cd poke-hgss-tracker

# 2. Configurer les variables d'environnement
cp .env.example .env.local
# Renseigner NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
# SUPABASE_SERVICE_ROLE_KEY et EXTENSION_API_SECRET dans .env.local

# 3. Installer les dépendances
npm install

# 4. Lancer le serveur de développement
npm run dev
```

### Vérifications & Build

```bash
npm test            # Exécute les tests unitaires Vitest
npm run lint        # Vérifie les règles ESLint
npx tsc --noEmit    # Vérifie le typage strict TypeScript
npm run build       # Compile le build de production Next.js
```
