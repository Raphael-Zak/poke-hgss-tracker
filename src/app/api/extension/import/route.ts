import { NextRequest, NextResponse } from 'next/server';
import { verifyExtensionAuth } from '@/lib/extension-auth';
import { getServiceSupabase } from '@/lib/supabase';
import { HGSS_CARDS_SEED } from '@/data/hgss-cards';
import { Card } from '@/types/database';
import {
  processAndImportCardListings,
  writeLastScrapeHealth,
  type RawScrapedListingInput,
  type ScrapeHealthStatus,
} from '@/lib/ebay-filtering';

const VALID_STATUSES: ScrapeHealthStatus[] = ['OK', 'CAPTCHA', 'ERREUR'];

export async function POST(req: NextRequest) {
  const auth = verifyExtensionAuth(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status || 401 });
  }

  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Corps JSON invalide.' }, { status: 400 });
    }

    const supabase = getServiceSupabase();

    if (body.mode === 'card') {
      const cardId = typeof body.cardId === 'string' ? body.cardId.trim() : '';
      const listings = Array.isArray(body.listings)
        ? (body.listings as RawScrapedListingInput[])
        : null;

      if (!cardId || !listings) {
        return NextResponse.json(
          { error: 'Champs requis manquants : cardId et listings[].' },
          { status: 400 }
        );
      }

      const { data: dbCards, error: cardsErr } = await supabase
        .from('cards')
        .select('*')
        .order('sort_order', { ascending: true });

      if (cardsErr) {
        throw new Error(`Erreur lecture cards: ${cardsErr.message}`);
      }

      const allCards = (
        dbCards && dbCards.length > 0 ? dbCards : HGSS_CARDS_SEED
      ) as Card[];

      const targetCard = allCards.find((c) => c.id === cardId);
      if (!targetCard) {
        return NextResponse.json(
          { error: `Carte introuvable : ${cardId}` },
          { status: 404 }
        );
      }

      const result = await processAndImportCardListings(
        targetCard,
        allCards,
        listings,
        supabase
      );

      return NextResponse.json(result);
    }

    if (body.mode === 'finalize') {
      const status = VALID_STATUSES.includes(body.status)
        ? (body.status as ScrapeHealthStatus)
        : 'ERREUR';
      const errorMessage =
        typeof body.errorMessage === 'string' && body.errorMessage.trim()
          ? body.errorMessage.trim()
          : null;

      const snapshot = {
        completedAt: new Date().toISOString(),
        status,
        cardsScanned: Math.max(0, Number(body.cardsScanned) || 0),
        rawListingsFound: Math.max(0, Number(body.rawListingsFound) || 0),
        filteredOutCount: Math.max(0, Number(body.filteredOutCount) || 0),
        alreadyExistingCount: Math.max(0, Number(body.alreadyExistingCount) || 0),
        insertedCount: Math.max(0, Number(body.insertedCount) || 0),
        captchaDetected: status === 'CAPTCHA',
        errorCount: errorMessage ? 1 : 0,
        errors: errorMessage ? [errorMessage] : [],
      };

      await writeLastScrapeHealth(snapshot, supabase);
      return NextResponse.json({ ok: true, snapshot });
    }

    return NextResponse.json(
      { error: 'Mode non supporté. Utilise "card" ou "finalize".' },
      { status: 400 }
    );
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Erreur lors de l’import extension.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
