-- ============================================================================
-- Migration 004 : Durcissement Sécurité PostgreSQL / RLS (Supabase Advisor)
-- ============================================================================
-- Corrige les 5 warnings du Security Advisor Supabase :
--   1. Function Search Path Mutable : public.recalculate_card_market_price
--   2. RLS Policy Always True       : public.cards, public.collection_items,
--                                     public.pending_scraped_sales, public.price_history
--
-- Prérequis avant exécution dans le SQL Editor de Supabase :
--   Remplace '<MON_EMAIL_ADMIN>' ci-dessous par l'adresse email exacte de ton
--   compte administrateur Supabase Auth.
--
-- Notes d'architecture :
--   - Les routes serveur (/api/extension/*, /api/scrape, /api/seed) et le SSR
--     utilisent `service_role`, qui contourne la RLS : aucun impact.
--   - `cards`, `collection_items` et `price_history` restent lisibles en mode
--     Public (`SELECT` pour `anon` et `authenticated`), et modifiables uniquement
--     par le compte administrateur unique.
--   - `pending_scraped_sales` (sas eBay) est restreinte à l'administrateur unique
--     y compris en lecture (`SELECT`).
-- ============================================================================

-- 1. Figer le search_path du trigger recalculate_card_market_price
ALTER FUNCTION public.recalculate_card_market_price()
  SET search_path = public, pg_temp;

-- 2. Activer la RLS sur les 4 tables métier (idempotent)
ALTER TABLE public.cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pending_scraped_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_history ENABLE ROW LEVEL SECURITY;

-- 3. Remplacement idempotent de toutes les politiques RLS sur les 4 tables
DO $$
DECLARE
  -- ⚠️ Remplace cette valeur par l'email exact de ton compte Admin Supabase Auth :
  v_admin_email constant text := '<MON_EMAIL_ADMIN>';
  v_pol record;
BEGIN
  IF v_admin_email = '<MON_EMAIL_ADMIN>' OR btrim(v_admin_email) = '' THEN
    RAISE EXCEPTION 'Remplace <MON_EMAIL_ADMIN> par ton email administrateur Supabase Auth avant d''exécuter cette migration.';
  END IF;

  -- Purge toutes les politiques existantes (y compris les anciennes politiques trop permissives)
  FOR v_pol IN
    SELECT tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('cards', 'collection_items', 'pending_scraped_sales', 'price_history')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', v_pol.policyname, v_pol.tablename);
  END LOOP;

  -- --------------------------------------------------------------------------
  -- Lecture publique (SELECT) : cards, collection_items, price_history
  -- --------------------------------------------------------------------------
  EXECUTE 'CREATE POLICY "Public read cards" ON public.cards FOR SELECT TO anon, authenticated USING (true)';
  EXECUTE 'CREATE POLICY "Public read collection_items" ON public.collection_items FOR SELECT TO anon, authenticated USING (true)';
  EXECUTE 'CREATE POLICY "Public read price_history" ON public.price_history FOR SELECT TO anon, authenticated USING (true)';

  -- --------------------------------------------------------------------------
  -- public.cards : écriture réservée à l'administrateur unique
  -- (nécessaire aussi pour le trigger recalculate_card_market_price)
  -- --------------------------------------------------------------------------
  EXECUTE format(
    'CREATE POLICY "Admin insert cards" ON public.cards FOR INSERT TO authenticated WITH CHECK (lower((select auth.jwt() ->> ''email'')) = lower(%L))',
    v_admin_email
  );
  EXECUTE format(
    'CREATE POLICY "Admin update cards" ON public.cards FOR UPDATE TO authenticated USING (lower((select auth.jwt() ->> ''email'')) = lower(%L)) WITH CHECK (lower((select auth.jwt() ->> ''email'')) = lower(%L))',
    v_admin_email,
    v_admin_email
  );
  EXECUTE format(
    'CREATE POLICY "Admin delete cards" ON public.cards FOR DELETE TO authenticated USING (lower((select auth.jwt() ->> ''email'')) = lower(%L))',
    v_admin_email
  );

  -- --------------------------------------------------------------------------
  -- public.collection_items : écriture réservée à l'administrateur unique
  -- --------------------------------------------------------------------------
  EXECUTE format(
    'CREATE POLICY "Admin insert collection_items" ON public.collection_items FOR INSERT TO authenticated WITH CHECK (lower((select auth.jwt() ->> ''email'')) = lower(%L))',
    v_admin_email
  );
  EXECUTE format(
    'CREATE POLICY "Admin update collection_items" ON public.collection_items FOR UPDATE TO authenticated USING (lower((select auth.jwt() ->> ''email'')) = lower(%L)) WITH CHECK (lower((select auth.jwt() ->> ''email'')) = lower(%L))',
    v_admin_email,
    v_admin_email
  );
  EXECUTE format(
    'CREATE POLICY "Admin delete collection_items" ON public.collection_items FOR DELETE TO authenticated USING (lower((select auth.jwt() ->> ''email'')) = lower(%L))',
    v_admin_email
  );

  -- --------------------------------------------------------------------------
  -- public.price_history : écriture réservée à l'administrateur unique
  -- --------------------------------------------------------------------------
  EXECUTE format(
    'CREATE POLICY "Admin insert price_history" ON public.price_history FOR INSERT TO authenticated WITH CHECK (lower((select auth.jwt() ->> ''email'')) = lower(%L))',
    v_admin_email
  );
  EXECUTE format(
    'CREATE POLICY "Admin update price_history" ON public.price_history FOR UPDATE TO authenticated USING (lower((select auth.jwt() ->> ''email'')) = lower(%L)) WITH CHECK (lower((select auth.jwt() ->> ''email'')) = lower(%L))',
    v_admin_email,
    v_admin_email
  );
  EXECUTE format(
    'CREATE POLICY "Admin delete price_history" ON public.price_history FOR DELETE TO authenticated USING (lower((select auth.jwt() ->> ''email'')) = lower(%L))',
    v_admin_email
  );

  -- --------------------------------------------------------------------------
  -- public.pending_scraped_sales : lecture ET écriture réservées à l'admin
  -- (l'extension Brave passe par /api/extension/import en service_role)
  -- --------------------------------------------------------------------------
  EXECUTE format(
    'CREATE POLICY "Admin read pending_scraped_sales" ON public.pending_scraped_sales FOR SELECT TO authenticated USING (lower((select auth.jwt() ->> ''email'')) = lower(%L))',
    v_admin_email
  );
  EXECUTE format(
    'CREATE POLICY "Admin insert pending_scraped_sales" ON public.pending_scraped_sales FOR INSERT TO authenticated WITH CHECK (lower((select auth.jwt() ->> ''email'')) = lower(%L))',
    v_admin_email
  );
  EXECUTE format(
    'CREATE POLICY "Admin update pending_scraped_sales" ON public.pending_scraped_sales FOR UPDATE TO authenticated USING (lower((select auth.jwt() ->> ''email'')) = lower(%L)) WITH CHECK (lower((select auth.jwt() ->> ''email'')) = lower(%L))',
    v_admin_email,
    v_admin_email
  );
  EXECUTE format(
    'CREATE POLICY "Admin delete pending_scraped_sales" ON public.pending_scraped_sales FOR DELETE TO authenticated USING (lower((select auth.jwt() ->> ''email'')) = lower(%L))',
    v_admin_email
  );
END $$;
