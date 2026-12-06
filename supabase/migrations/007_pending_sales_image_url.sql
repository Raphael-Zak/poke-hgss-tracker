-- ============================================================================
-- Migration 007 : Miniature eBay des annonces du Sas (pending_scraped_sales)
-- ============================================================================
-- Ajoute une colonne nullable image_url (URL https://*.ebayimg.com validée côté
-- API /api/extension/import) pour afficher un aperçu de l'annonce dans le Sas.
-- Aucune politique RLS n'est modifiée (lecture/écriture Admin uniquement, 004).
--
-- À exécuter manuellement dans le SQL Editor de Supabase.
-- ============================================================================

ALTER TABLE public.pending_scraped_sales
  ADD COLUMN IF NOT EXISTS image_url text;
