import { NextResponse } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase';

export async function GET() {
  try {
    const supabase = getServiceSupabase();
    const { data, error } = await supabase
      .from('scraper_health')
      .select('*')
      .eq('id', 'ebay')
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json({ lastRun: null });
    }

    return NextResponse.json({
      lastRun: {
        completedAt: data.completed_at,
        status: data.status,
        cardsScanned: data.cards_scanned ?? 0,
        rawListingsFound: data.raw_listings_found ?? 0,
        insertedCount: data.inserted_count ?? 0,
      },
    });
  } catch {
    return NextResponse.json({ lastRun: null });
  }
}
