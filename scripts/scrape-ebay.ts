import * as dotenv from 'dotenv';
import path from 'path';

// Charge .env.local en développement local (sans écraser les variables injectées par GitHub Actions)
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config();

async function main() {
  const { getServiceSupabase } = await import('../src/lib/supabase');
  const { runEbayScraperForCards } = await import('../src/lib/ebay-scraper');
  const { HGSS_CARDS_SEED } = await import('../src/data/hgss-cards');

  const args = process.argv.slice(2);
  const limitArg = args.find((a) => a.startsWith('--limit='));
  const cardIdArg = args.find((a) => a.startsWith('--card='));

  const limit = limitArg ? parseInt(limitArg.split('=')[1], 10) : null;
  const targetCardId = cardIdArg ? cardIdArg.split('=')[1] : null;

  console.log('==========================================================');
  console.log('🚀 PokéHGSS Tracker — Démarrage du Scraper eBay FR');
  console.log('==========================================================');

  const supabase = getServiceSupabase();
  const { data: dbCards, error: cardsErr } = await supabase
    .from('cards')
    .select('*')
    .order('sort_order', { ascending: true });

  if (cardsErr) {
    console.error('❌ Erreur lors de la lecture de la table cards :', cardsErr.message);
    process.exit(1);
  }

  const allCards = (dbCards && dbCards.length > 0 ? dbCards : HGSS_CARDS_SEED) as typeof HGSS_CARDS_SEED;

  let cardsToScrape = [...allCards];
  if (targetCardId) {
    cardsToScrape = cardsToScrape.filter((c) => c.id === targetCardId);
    if (cardsToScrape.length === 0) {
      console.error(`❌ Aucune carte trouvée avec l'ID "${targetCardId}".`);
      process.exit(1);
    }
  } else if (limit && !isNaN(limit) && limit > 0) {
    cardsToScrape = cardsToScrape.slice(0, limit);
  }

  console.log(`📋 Cartes à scanner : ${cardsToScrape.length} / ${allCards.length}`);

  const summary = await runEbayScraperForCards(cardsToScrape, allCards, {
    maxItemsPerCard: 10,
    delayMsBetweenCards: 1500,
  });

  console.log('\n==========================================================');
  console.log('✅ Résumé de la session de scraping eBay FR :');
  console.log(`   • Statut santé                : ${summary.status}`);
  console.log(`   • Cartes scannées             : ${summary.cardsScanned}`);
  console.log(`   • Annonces brutes analysées   : ${summary.rawListingsFound}`);
  console.log(`   • Annonces filtrées (exclues) : ${summary.filteredOutCount}`);
  console.log(`   • Annonces déjà en base       : ${summary.alreadyExistingCount}`);
  console.log(`   • Nouvelles ventes insérées   : ${summary.insertedCount}`);
  console.log('==========================================================');

  if (summary.insertedItems.length > 0) {
    console.log('\n📥 Détail des nouvelles ventes ajoutées au sas (PENDING) :');
    for (const item of summary.insertedItems) {
      const lotBadge = item.is_lot_suspected ? '[LOT]' : '[SINGLE]';
      console.log(
        `   - ${lotBadge} ${item.total_price.toFixed(2)} € | ${item.sale_date} | Cartes: [${item.matched_card_ids.join(', ')}] | ${item.title}`
      );
    }
  }

  if (summary.errors.length > 0) {
    console.warn('\n⚠️ Avertissements / Erreurs sur certaines cartes :');
    for (const err of summary.errors) {
      console.warn(`   - ${err}`);
    }
  }

  if (summary.captchaDetected || summary.status === 'ERREUR') {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('❌ Erreur fatale du scraper eBay :', err);
  process.exit(1);
});
