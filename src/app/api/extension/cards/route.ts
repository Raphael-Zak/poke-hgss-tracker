import { NextRequest, NextResponse } from 'next/server';
import { verifyExtensionAuth } from '@/lib/extension-auth';
import { getServiceSupabase } from '@/lib/supabase';
import { HGSS_CARDS_SEED } from '@/data/hgss-cards';
import { Card } from '@/types/database';
import { buildEbaySoldSearchUrl, buildSearchQueryForCard } from '@/lib/ebay-filtering';

export async function GET(req: NextRequest) {
  const auth = verifyExtensionAuth(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }

  try {
    const supabase = getServiceSupabase();
    const { data: dbCards, error } = await supabase
      .from('cards')
      .select('*')
      .order('sort_order', { ascending: true });

    if (error) {
      throw new Error(`Erreur lecture cards: ${error.message}`);
    }

    const allCards = (
      dbCards && dbCards.length > 0 ? dbCards : HGSS_CARDS_SEED
    ) as Card[];

    const cards = allCards.map((card) => ({
      id: card.id,
      name: card.name,
      number: card.card_number,
      extension: card.set_name,
      category: card.category,
      searchUrl: buildEbaySoldSearchUrl(buildSearchQueryForCard(card)),
    }));

    return NextResponse.json({ cards });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Erreur lors de la récupération des cartes.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
