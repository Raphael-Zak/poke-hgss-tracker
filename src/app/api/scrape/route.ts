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

    const errors = Array.isArray(data.errors) ? (data.errors as string[]) : [];

    return NextResponse.json({
      lastRun: {
        completedAt: data.completed_at,
        status: data.status,
        cardsScanned: data.cards_scanned ?? 0,
        rawListingsFound: data.raw_listings_found ?? 0,
        filteredOutCount: data.filtered_out_count ?? 0,
        alreadyExistingCount: data.already_existing_count ?? 0,
        insertedCount: data.inserted_count ?? 0,
        captchaDetected: Boolean(data.captcha_detected),
        errorCount: errors.length,
      },
    });
  } catch {
    return NextResponse.json({ lastRun: null });
  }
}
