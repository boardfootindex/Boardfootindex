import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SCRAPER_API_KEY = process.env.SCRAPER_API_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables.');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// Tracked Georgia big-box retail items
const TRACKED_ITEMS = [
  {
    store_code: 'LOWES-1958',
    store_name: "Lowe's Home Improvement — Madison (#1958)",
    city: 'Madison',
    state: 'GA',
    address: '1821 Eatonton Hwy, Madison, GA 30650',
    phone: '(706) 343-0720',
    item_name: '2 in. x 4 in. x 8 ft. #2 Prime KD Framing Stud',
    unit: 'Per Stud',
    fallback_price: 4.65,
    url: 'https://www.lowes.com/pd/Severe-Weather-Common-2-in-x-4-in-x-8-ft-Actual-1-5-in-x-3-5-in-x-8-ft-2-Prime-Southern-Yellow-Pine-Lumber/1000010539'
  },
  {
    store_code: 'HD-0165',
    store_name: 'The Home Depot — Covington (#0165)',
    city: 'Covington',
    state: 'GA',
    address: '13171 Highway 142 NW, Covington, GA 30014',
    phone: '(770) 784-0197',
    item_name: '2 in. x 4 in. x 96 in. #2 Premium KD-HT Stud',
    unit: 'Per Stud',
    fallback_price: 3.98,
    url: 'https://www.homedepot.com/p/2-in-x-4-in-x-96-in-2-Premium-Grade-Kiln-Dried-Heat-Treated-Spruce-Pine-Fir-Stud-161640/202091220'
  }
];

async function fetchLivePrice(url, fallbackPrice) {
  if (!SCRAPER_API_KEY || !url) return fallbackPrice;
  try {
    const proxyUrl = `https://api.scraperapi.com?api_key=${SCRAPER_API_KEY}&url=${encodeURIComponent(url)}&render=true`;
    const res = await fetch(proxyUrl, { signal: AbortSignal.timeout(45000) });
    if (!res.ok) return fallbackPrice;
    const html = await res.text();
    const match = html.match(/"price"\s*:\s*"?(\d+\.\d{2})"?/) || html.match(/\$(\d+\.\d{2})/);
    if (match && parseFloat(match[1]) > 1 && parseFloat(match[1]) < 500) {
      return parseFloat(match[1]);
    }
  } catch (err) {
    console.warn(`Fetch fallback used for ${url}:`, err.message);
  }
  return fallbackPrice;
}

async function run() {
  const now = new Date().toISOString();

  for (const item of TRACKED_ITEMS) {
    const price = await fetchLivePrice(item.url, item.fallback_price);
    const { error } = await supabase
      .from('retail_store_prices')
      .upsert(
        {
          store_code: item.store_code,
          store_name: item.store_name,
          city: item.city,
          state: item.state,
          address: item.address,
          phone: item.phone,
          item_name: item.item_name,
          unit: item.unit,
          price,
          updated_at: now
        },
        { onConflict: 'store_code,item_name' }
      );

    if (error) {
      console.error(`Supabase upsert failed for ${item.store_code}:`, error.message);
    } else {
      console.log(`Updated ${item.store_code} - ${item.item_name}: $${price.toFixed(2)}`);
    }
  }
}

run();
