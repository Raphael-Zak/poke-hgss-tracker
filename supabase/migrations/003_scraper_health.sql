-- Table singleton de suivi de santé du scraper eBay FR
-- Partagée entre les exécutions GitHub Actions (scripts/scrape-ebay.ts) et l'interface Admin (/api/scrape)

create table if not exists public.scraper_health (
  id text primary key default 'ebay',
  status text not null,
  captcha_detected boolean not null default false,
  cards_scanned integer not null default 0,
  raw_listings_found integer not null default 0,
  filtered_out_count integer not null default 0,
  already_existing_count integer not null default 0,
  inserted_count integer not null default 0,
  errors text[] not null default '{}',
  completed_at timestamptz not null default now()
);

alter table public.scraper_health enable row level security;

create policy "Authenticated users can read scraper_health"
  on public.scraper_health
  for select
  to authenticated
  using (true);
