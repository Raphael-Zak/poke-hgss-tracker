import { NextRequest, NextResponse } from 'next/server';
import { getServiceSupabase, supabase as publicSupabase } from '@/lib/supabase';
import { HGSS_CARDS_SEED } from '@/data/hgss-cards';

export async function GET(req: NextRequest) {
  try {
    // En production, exiger un jeton Administrateur Supabase valide
    if (process.env.NODE_ENV === 'production') {
      const authHeader = req.headers.get('authorization');
      const token = authHeader?.startsWith('Bearer ')
        ? authHeader.slice(7)
        : null;

      if (!token) {
        return NextResponse.json(
          {
            success: false,
            error: 'Accès refusé en production : jeton Administrateur requis.',
          },
          { status: 401 }
        );
      }

      const { data: userData, error: authErr } =
        await publicSupabase.auth.getUser(token);
      if (authErr || !userData?.user) {
        return NextResponse.json(
          {
            success: false,
            error: 'Accès refusé : session Administrateur invalide.',
          },
          { status: 403 }
        );
      }
    }

    const supabase = getServiceSupabase();

    // 1. Insérer ou mettre à jour les 51 cartes de référence
    const { error: cardsError } = await supabase
      .from('cards')
      .upsert(HGSS_CARDS_SEED, { onConflict: 'id' });

    if (cardsError) {
      throw new Error(`Erreur insertion cards: ${cardsError.message}`);
    }

    // 2. Initialiser les emplacements de collection (ignoreDuplicates protège tes données existantes)
    const collectionRows = HGSS_CARDS_SEED.map((card) => ({
      card_id: card.id,
      is_owned: false,
    }));

    const { error: collectionError } = await supabase
      .from('collection_items')
      .upsert(collectionRows, { onConflict: 'card_id', ignoreDuplicates: true });

    if (collectionError) {
      throw new Error(`Erreur initialisation collection_items: ${collectionError.message}`);
    }

    // 3. Amorcer le premier point d'historique (MANUAL_INIT) uniquement pour les cartes qui n'en ont pas encore
    const { data: existingInitRows, error: fetchInitError } = await supabase
      .from('price_history')
      .select('card_id')
      .eq('sale_type', 'MANUAL_INIT');

    if (fetchInitError) {
      throw new Error(`Erreur lecture price_history: ${fetchInitError.message}`);
    }

    const existingCardIds = new Set((existingInitRows || []).map((r) => r.card_id));
    const missingInitCards = HGSS_CARDS_SEED.filter((card) => !existingCardIds.has(card.id));

    if (missingInitCards.length > 0) {
      const initialHistoryRows = missingInitCards.map((card) => ({
        card_id: card.id,
        price: card.initial_price,
        sale_date: new Date().toISOString().split('T')[0],
        sale_type: 'MANUAL_INIT',
        platform: 'Cardmarket / eBay FR (Cote initiale)',
        condition_detected: 'Bon état - Excellent',
        source_title: 'Cote initiale de référence (Amorçage)',
      }));

      const { error: historyError } = await supabase
        .from('price_history')
        .insert(initialHistoryRows);

      if (historyError) {
        throw new Error(`Erreur amorçage price_history: ${historyError.message}`);
      }
    }

    const primeCount = HGSS_CARDS_SEED.filter((c) => c.category === 'PRIME').length;
    const legendeCount = HGSS_CARDS_SEED.filter((c) => c.category === 'LEGENDE').length;

    return NextResponse.json({
      success: true,
      message: 'Base de données synchronisée avec succès !',
      summary: {
        total_cards: HGSS_CARDS_SEED.length,
        prime_cards: primeCount,
        legende_halves: legendeCount,
        newly_initialized_prices: missingInitCards.length,
      },
    });
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Erreur inconnue';
    return NextResponse.json({ success: false, error: errorMessage }, { status: 500 });
  }
}