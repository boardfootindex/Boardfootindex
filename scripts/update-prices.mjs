// scripts/update-prices.mjs
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://atfzmiysioscncztytvu.supabase.co';
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  'sb_publishable_K66EHMpK9sulhGWaHdhPSQ_rm0AvcZG';

const SCRAPER_API_KEY = process.env.SCRAPER_API_KEY || '';
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

function extractPriceFromHtml(html) {
  if (!html) return null;

  // 1. Check JSON-LD / embedded structured product pricing
  const jsonPriceMatches = [
    /"price"\s*:\s*"?(\d+\.\d{2})"?/i,
    /"sellingPrice"\s*:\s*"?(\d+\.\d{2})"?/i,
    /"currentPrice"\s*:\s*"?(\d+\.\d{2})"?/i,
    /"finalPrice"\s*:\s*"?(\d+\.\d{2})"?/i,
    /itemprop="price"\s+content="(\d+\.\d{2})"/i
  ];

  for (const regex of jsonPriceMatches) {
    const match = html.match(regex);
    if (match && match[1]) {
      const parsed = parseFloat(match[1]);
      if (!Number.isNaN(parsed) && parsed > 0.5 && parsed < 5000) {
        return parsed;
      }
    }
  }

  return null;
}

async function fetchStoreLocalizedPage(targetUrl, zipCode = '') {
  if (!targetUrl || !targetUrl.startsWith('http')) return null;

  const urlWithZip = zipCode
    ? `${targetUrl}${targetUrl.includes('?') ? '&' : '?'}zip=${encodeURIComponent(zipCode)}`
    : targetUrl;

  const fetchUrl = SCRAPER_API_KEY
    ? `https://api.scraperapi.com?api_key=${encodeURIComponent(SCRAPER_API_KEY)}&country_code=us&url=${encodeURIComponent(urlWithZip)}`
    : urlWithZip;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);

    const res = await fetch(fetchUrl, {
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
      return { status: 404, html: '' };
    }
    if (!res.ok) {
      return null;
    }

    const html = await res.text();
    return { status: 200, html };
  } catch {
    return null;
  }
}

async function syncMainLumberPrices(nowIso) {
  const { data: rows, error } = await supabase.from('lumber_prices').select('*');
  if (error) {
    console.warn('Skipping lumber_prices sync:', error.message);
    return;
  }

  let verified = 0;
  for (const row of rows) {
    const page = await fetchStoreLocalizedPage(row.source_url);
    const patch = { updated_at: nowIso };

    if (page) {
      if (page.status === 404) {
        patch.stock_status = 'out_of_stock';
        patch.stock_note = 'Listing unavailable (404)';
      } else {
        const lower = page.html.toLowerCase();
        if (
          lower.includes('out of stock online') ||
          lower.includes('currently unavailable') ||
          lower.includes('item is no longer available')
        ) {
          patch.stock_status = 'out_of_stock';
          patch.stock_note = 'Out of stock online';
        } else {
          patch.stock_status = 'in_stock';
          patch.stock_note = null;
        }

        const livePrice = extractPriceFromHtml(page.html);
        if (livePrice !== null) {
          patch.unit_price = livePrice;
        }
      }
    }

    const { error: upErr } = await supabase
      .from('lumber_prices')
      .update(patch)
      .eq('id', row.id);

    if (!upErr) verified++;
  }

  console.log(`Main index synced: ${verified}/${rows.length} rows.`);
}

async function syncRetailStorePrices(nowIso) {
  const { data: storeRows, error } = await supabase
    .from('retail_store_prices')
    .select('*');

  if (error) {
    console.warn('Skipping retail_store_prices sync (table not created yet?):', error.message);
    return;
  }

  let updatedStores = 0;
  for (const row of storeRows) {
    const page = await fetchStoreLocalizedPage(row.product_url, row.zip_code);
    const patch = { updated_at: nowIso };

    if (page && page.status === 200) {
      const livePrice = extractPriceFromHtml(page.html);
      if (livePrice !== null) {
        patch.price = livePrice;
      }
    }

    const { error: upErr } = await supabase
      .from('retail_store_prices')
      .update(patch)
      .eq('id', row.id);

    if (!upErr) updatedStores++;
  }

  console.log(`Store-level retail prices synced: ${updatedStores}/${storeRows.length} store items.`);
}

async function run() {
  console.log('Starting BoardfootIndex automated price sync...');
  const nowIso = new Date().toISOString();

  await syncMainLumberPrices(nowIso);
  await syncRetailStorePrices(nowIso);

  console.log('Sync finished cleanly.');
}

run().catch((err) => {
  console.error('Fatal sync error:', err);
  process.exit(1);
});
