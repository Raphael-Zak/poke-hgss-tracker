-- ============================================================================
-- Migration 006 : Trigger recalculate_card_market_price() sur INSERT / UPDATE / DELETE
-- ============================================================================
-- Étend le recalcul automatique de public.cards.current_market_price à
-- l'UPDATE d'une vente de public.price_history (édition inline Admin), en plus
-- de l'INSERT et du DELETE.
--
-- Règle métier inchangée : moyenne arrondie à 2 décimales des 5 entrées les plus
-- récentes (sale_date DESC, created_at DESC) de la carte, sinon initial_price.
--
-- Sécurité : fonction en SECURITY INVOKER (défaut), search_path figé à
-- public, pg_temp. Aucune politique RLS n'est modifiée (voir migration 004).
--
-- À exécuter manuellement dans le SQL Editor de Supabase.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.recalculate_card_market_price()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_card_ids text[];
  v_card_id text;
  v_avg_price numeric;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_card_ids := ARRAY[OLD.card_id::text];
  ELSIF TG_OP = 'INSERT' THEN
    v_card_ids := ARRAY[NEW.card_id::text];
  ELSE
    IF OLD.card_id IS DISTINCT FROM NEW.card_id THEN
      v_card_ids := ARRAY[OLD.card_id::text, NEW.card_id::text];
    ELSE
      v_card_ids := ARRAY[NEW.card_id::text];
    END IF;
  END IF;

  FOREACH v_card_id IN ARRAY v_card_ids LOOP
    SELECT ROUND(AVG(sub.price)::numeric, 2)
      INTO v_avg_price
      FROM (
        SELECT ph.price
        FROM public.price_history ph
        WHERE ph.card_id::text = v_card_id
        ORDER BY ph.sale_date DESC, ph.created_at DESC
        LIMIT 5
      ) sub;

    UPDATE public.cards
       SET current_market_price = COALESCE(v_avg_price, initial_price)
     WHERE id::text = v_card_id;
  END LOOP;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

-- Supprimer tout trigger existant sur price_history qui appelle cette fonction
DO $$
DECLARE
  v_trg record;
BEGIN
  FOR v_trg IN
    SELECT t.tgname
    FROM pg_trigger t
    WHERE t.tgrelid = 'public.price_history'::regclass
      AND NOT t.tgisinternal
      AND t.tgfoid = 'public.recalculate_card_market_price'::regproc
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.price_history', v_trg.tgname);
  END LOOP;
END $$;

CREATE TRIGGER trg_recalculate_card_market_price
  AFTER INSERT OR UPDATE OR DELETE ON public.price_history
  FOR EACH ROW
  EXECUTE FUNCTION public.recalculate_card_market_price();
