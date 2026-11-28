-- ============================================================================
-- Migration 005 : Nettoyage des colonnes obsolètes de public.scraper_health
-- ============================================================================
-- Supprime les 4 colonnes de debug héritées de l'ancien scraper Playwright
-- serveur qui ne sont plus alimentées par l'extension Brave MV3 ni affichées
-- dans l'interface :
--   - filtered_out_count
--   - already_existing_count
--   - captcha_detected (redondant avec status = 'CAPTCHA')
--   - errors
--
-- ⚠️ ATTENTION : opération DDL destructive (DROP COLUMN).
-- À exécuter manuellement dans le SQL Editor de Supabase uniquement après
-- déploiement du code applicatif qui n'écrit/ne lit plus ces colonnes.
-- ============================================================================

ALTER TABLE public.scraper_health
  DROP COLUMN IF EXISTS filtered_out_count,
  DROP COLUMN IF EXISTS already_existing_count,
  DROP COLUMN IF EXISTS captcha_detected,
  DROP COLUMN IF EXISTS errors;
