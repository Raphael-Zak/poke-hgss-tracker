import fs from 'fs';
import os from 'os';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import { getServiceSupabase, supabase as publicSupabase } from '@/lib/supabase';
import { HGSS_CARDS_SEED } from '@/data/hgss-cards';
import { Card } from '@/types/database';

const HEALTH_CACHE_PATH = path.join(os.tmpdir(), 'poke-hgss-last-scrape.json');

export async function GET() {
  try {
    if (!fs.existsSync(HEALTH_CACHE_PATH)) {
      return NextResponse.json({ lastRun: null });
    }
    const raw = fs.readFileSync(HEALTH_CACHE_PATH, 'utf-8');
    return NextResponse.json({ lastRun: JSON.parse(raw) });
  } catch {
    return NextResponse.json({ lastRun: null });
  }
}

export async function POST(req: NextRequest) {
  try {
    // 1. Vérification de l'authentification Administrateur
    const authHeader = req.headers.get('authorization');
    const token = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7)
      : null;

    if (!token) {
      return NextResponse.json(
        {
          success: false,
          error: 'Non autorisé : connecte-toi en mode Administrateur pour lancer le scraper.',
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
          error: 'Session Administrateur expirée ou invalide.',
        },
        { status: 403 }
      );
    }

    // 2. Protection sur l'environnement Serverless Vercel (où le binaire Chromium de 200 Mo n'est pas embarqué)
    if (process.env.VERCEL === '1') {
      return NextResponse.json(
        {
          success: false,
          error:
            'Sur Vercel (production), le scraping Playwright est exécuté par GitHub Actions (tous les jours à 03h00 UTC ou via le bouton "Run workflow" dans l’onglet Actions de ton dépôt GitHub). Le lancement direct depuis ce bouton fonctionne en local (npm run dev).',
        },
        { status: 400 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const cardId: string | undefined = body?.cardId;
    const limit: number | undefined = body?.limit;

    const supabase = getServiceSupabase();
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

    let cardsToScrape = [...allCards];
    if (cardId && cardId !== 'ALL') {
      cardsToScrape = allCards.filter((c) => c.id === cardId);
    } else if (limit && limit > 0) {
      cardsToScrape = allCards.slice(0, limit);
    }

    // Import dynamique pour éviter d'alourdir le bundle Serverless au démarrage
    const { runEbayScraperForCards } = await import('@/lib/ebay-scraper');

    const summary = await runEbayScraperForCards(cardsToScrape, allCards, {
      maxItemsPerCard: 8,
      delayMsBetweenCards: 900,
    });

    return NextResponse.json({
      success: true,
      summary,
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Erreur lors du scraping eBay';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
