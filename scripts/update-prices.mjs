// scripts/update-prices.mjs
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://atfzmiysioscncztytvu.supabase.co';
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  'sb_publishable_K66EHMpK9sulhGWaHdhPSQ_rm0AvcZG';

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function checkListingAvailability(url) {
  if (!url || !url.startsWith('http')) return null;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml'
      }
    });

    clearTimeout(timeout);

    if (res.status === 404 || res.status === 410) {
      return { stock_status: 'out_of_stock', stock_note: 'Listing unavailable (404)' };
    }

    // Retail sites often return 403/429 to datacenter IPs; keep existing price/status intact
    if (!res.ok) {
      return null;
    }

    const html = await res.text();
    const lower = html.toLowerCase();

    if (
      lower.includes('out of stock online') ||
      lower.includes('currently unavailable') ||
      lower.includes('item is no longer available')
    ) {
      return { stock_status: 'out_of_stock', stock_note: 'Out of stock online' };
    }

    return { stock_status: 'in_stock', stock_note: null };
  } catch {
    // Network timeout or retail block — preserve existing row data without failing the job
    return null;
  }
}

async function run() {
  console.log('Connecting to Supabase lumber_prices table...');

  const { data: rows, error } = await supabase
    .from('lumber_prices')
    .select('*');

  if (error) {
    console.error('Supabase fetch error:', error.message);
    process.exit(1);
  }

  console.log(`Loaded ${rows.length} rows from lumber_prices.`);
  const nowIso = new Date().toISOString();
  let updatedCount = 0;

  for (const row of rows) {
    const check = await checkListingAvailability(row.source_url);
    const patch = {
      updated_at: nowIso
    };

    if (check) {
      patch.stock_status = check.stock_status;
      patch.stock_note = check.stock_note;
    }

    const { error: updateErr } = await supabase
      .from('lumber_prices')
      .update(patch)
      .eq('id', row.id);

    if (updateErr) {
      console.warn(`Skipped update for row ${row.id}: ${updateErr.message}`);
    } else {
      updatedCount++;
    }
  }

  console.log(`Sync complete. Verified ${updatedCount}/${rows.length} rows.`);
}

run().catch((err) => {
  console.error('Unexpected error:', err);
  process.exit(1);
});
