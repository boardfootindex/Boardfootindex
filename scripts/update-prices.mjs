import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SCRAPER_API_KEY = process.env.SCRAPER_API_KEY || "";
const WEBHOOK_URL = process.env.WEBHOOK_URL || "";
const ENABLE_JS_RENDER_FALLBACK = process.env.ENABLE_JS_RENDER_FALLBACK === "true";

const REQUEST_TIMEOUT_MS = 30000;
const REQUEST_DELAY_MS = 1200;
const CONCURRENCY = 1;
const MAX_RETRIES = 2;

// Recurring site/promo/shipping decoys seen across retailer HTML/JSON-LD
const BLOCKED_DECOY_PRICES = new Set([5, 10, 45, 99, 100, 299]);
const DECOY_BASELINE_TOLERANCE_PCT = 0.05; // Allow decoy value only within +/-5% of a verified positive baseline
const OUTLIER_MIN_MULTIPLIER = 0.65;
const OUTLIER_MAX_MULTIPLIER = 1.5;

// Sensible retail unit-price sanity bounds by category (blocks promo fragments & pallet/bundle prices)
const CATEGORY_PRICE_BOUNDS = {
  "framing & posts": { min: 2, max: 120 },
  "headers & beams": { min: 15, max: 450 },
  "sheathing & subfloor": { min: 8, max: 140 },
  "cabinet plywood & sheet": { min: 12, max: 220 },
  "cabinet plywood": { min: 12, max: 220 },
  "trim & paneling": { min: 2, max: 150 },
  "hardwood lumber": { min: 2, max: 180 },
};
const DEFAULT_PRICE_BOUNDS = { min: 2, max: 450 };

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const report = {
  updated: [],
  outlier_flagged: [],
  outOfStock: [],
  unparsed: [],
  urlAudits: [],
  failed: [],
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Only direct retailer product pages may consume scraper credits.
function isRetailProductUrl(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port) return false;
    switch (parsed.hostname) {
      case "www.homedepot.com":
      case "homedepot.com":
        return /^\/p\/(?:[^/]+\/)?\d+\/?$/.test(parsed.pathname);
      case "www.lowes.com":
      case "lowes.com":
        return /^\/pd\/(?:[^/]+\/)?\d+\/?$/.test(parsed.pathname);
      default:
        return false;
    }
  } catch {
    return false;
  }
}

function extractTitle(html = "") {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match ? match[1].replace(/\s+/g, " ").trim() : "";
}

function getCategoryPriceBounds(category = "") {
  const key = String(category || "").trim().toLowerCase();
  return CATEGORY_PRICE_BOUNDS[key] || DEFAULT_PRICE_BOUNDS;
}

function isBlockedDecoyPrice(num, currentPrice = null) {
  if (!Number.isFinite(num)) return true;
  const rounded = Number(num.toFixed(2));
  if (!BLOCKED_DECOY_PRICES.has(rounded)) return false;

  const baseline = Number(currentPrice);
  if (Number.isFinite(baseline) && baseline > 0) {
    const variance = Math.abs(rounded - baseline) / baseline;
    if (variance <= DECOY_BASELINE_TOLERANCE_PCT) {
      return false;
    }
  }
  return true;
}

function isValidPriceCandidate(num, currentPrice = null) {
  return (
    Number.isFinite(num) &&
    num >= 1 &&
    num <= 2000 &&
    !isBlockedDecoyPrice(num, currentPrice)
  );
}

function normalizeFractionChars(str) {
  const map = {
    "¼": " 1/4",
    "½": " 1/2",
    "¾": " 3/4",
    "⅛": " 1/8",
    "⅜": " 3/8",
    "⅝": " 5/8",
    "⅞": " 7/8",
  };
  return String(str || "").replace(/[¼½¾⅛⅜⅝⅞]/g, (ch) => map[ch] || ch);
}

function parseDimPart(part) {
  const clean = normalizeFractionChars(part)
    .trim()
    .replace(/["'′″]/g, "")
    .replace(/\b(?:in|inch|inches|ft|feet|foot)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return NaN;

  const mixed = clean.match(/^(\d+)\s*[-\s]\s*(\d+)\s*\/\s*(\d+)$/);
  if (mixed) {
    const den = Number(mixed[3]);
    return den > 0 ? Number(mixed[1]) + Number(mixed[2]) / den : NaN;
  }

  const frac = clean.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (frac) {
    const den = Number(frac[2]);
    return den > 0 ? Number(frac[1]) / den : NaN;
  }

  if (/^\d+(?:\.\d+)?$/.test(clean)) {
    return Number(clean);
  }

  return NaN;
}

function parseDimensionsToBf(dimensions) {
  const dim = String(dimensions || "").replace(/\([^)]*\)/g, " ").trim();
  if (!dim) return 0;

  const parts = dim.split(/\s*[x×]\s*/i);
  if (parts.length !== 3) return 0;

  const thicknessIn = parseDimPart(parts[0]);
  const widthIn = parseDimPart(parts[1]);
  let lengthFt = parseDimPart(parts[2]);

  if (
    !Number.isFinite(thicknessIn) || thicknessIn <= 0 ||
    !Number.isFinite(widthIn) || widthIn <= 0 ||
    !Number.isFinite(lengthFt) || lengthFt <= 0
  ) {
    return 0;
  }

  const lenPart = parts[2];
  if (
    (/["″]|\bin(?:ch(?:es)?)?\b/i.test(lenPart)) &&
    !(/['′]|\b(?:ft|feet|foot)\b/i.test(lenPart))
  ) {
    lengthFt = lengthFt / 12;
  }

  return (thicknessIn * widthIn * lengthFt) / 12;
}

function isSheetProduct(pricingUnit = "", materialName = "") {
  const unit = String(pricingUnit || "").trim().toLowerCase();
  if (unit === "sheet" || unit === "per_sheet") {
    return true;
  }
  const name = String(materialName || "").toLowerCase();
  if (/\b(plywood|osb|mdf|subfloor|sheathing|panel)\b/i.test(name)) {
    return true;
  }
  return false;
}

function calculateNominalPricePerBf(unitPrice, dimensions = "", pricingUnit = "", materialName = "") {
  if (!Number.isFinite(unitPrice) || unitPrice <= 0) return null;

  if (isSheetProduct(pricingUnit, materialName)) {
    return null;
  }

  const boardFeet = parseDimensionsToBf(dimensions);
  if (!Number.isFinite(boardFeet) || boardFeet <= 0) return null;
  return Number((unitPrice / boardFeet).toFixed(2));
}

function detectOutOfStock(html = "") {
  if (
    /https?:\/\/schema\.org\/OutOfStock/i.test(html) ||
    /"availability"\s*:\s*"[^"]*OutOfStock/i.test(html)
  ) {
    return "JSON-LD availability is OutOfStock";
  }

  const visibleText = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const oosPatterns = [
    /\bout of stock\b/i,
    /\bcurrently unavailable\b/i,
    /\btemporarily unavailable\b/i,
    /\bsold out\b/i,
    /\bnot available in (your )?store\b/i,
  ];

  for (const pattern of oosPatterns) {
    if (pattern.test(visibleText)) {
      return `Matched "${pattern.source}"`;
    }
  }

  return null;
}

function extractJsonLdPrices(html = "", currentPrice = null) {
  const prices = [];
  const scriptMatches = [
    ...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi),
  ];

  for (const match of scriptMatches) {
    try {
      const data = JSON.parse(match[1].trim());
      const stack = [data];
      while (stack.length > 0) {
        const current = stack.pop();
        if (!current || typeof current !== "object") continue;
        if (Array.isArray(current)) {
          stack.push(...current);
          continue;
        }
        if (current.offers) {
          stack.push(current.offers);
        }
        for (const key of ["price", "lowPrice", "highPrice"]) {
          if (current[key] !== undefined && current[key] !== null) {
            const num = Number.parseFloat(String(current[key]).replace(/[^0-9.]/g, ""));
            if (isValidPriceCandidate(num, currentPrice)) {
              prices.push(num);
            }
          }
        }
        for (const val of Object.values(current)) {
          if (val && typeof val === "object") stack.push(val);
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }

  return prices;
}

function extractEmbeddedScriptPrices(html = "", currentPrice = null) {
  const prices = [];
  const scriptMatches = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];

  const priceKeyRegex =
    /"(?:price|salePrice|sellingPrice|unitPrice|finalPrice|regularPrice|offerPrice|value)"\s*:\s*"?\$?\s*(\d{1,4}(?:\.\d{1,2})?)"?/gi;

  for (const scriptMatch of scriptMatches) {
    const content = scriptMatch[1];
    if (!content || content.length < 20) continue;

    for (const match of content.matchAll(priceKeyRegex)) {
      const num = Number.parseFloat(match[1]);
      if (isValidPriceCandidate(num, currentPrice)) {
        prices.push(num);
      }
    }
  }

  return prices;
}

function extractHtmlTextPrices(html = "", currentPrice = null) {
  const cleanedHtml = html
    .replace(/<(del|s|strike)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ");

  const text = cleanedHtml
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const badContextRegex =
    /\b(per\s*(sq\.?\s*ft|sqft|lf|linear\s*ft|ft|bf|board\s*ft)|\/\s*(ft|sqft|lf|bf)|sample|swatch|save\s*\$)\b/i;

  const matches = [...text.matchAll(/\$\s*(\d{1,4}(?:,\d{3})*(?:\.\d{1,2})?)/g)];
  const candidates = [];

  for (const match of matches) {
    const val = Number.parseFloat(match[1].replace(/,/g, ""));
    if (!isValidPriceCandidate(val, currentPrice)) continue;

    const start = Math.max(0, (match.index ?? 0) - 40);
    const end = Math.min(text.length, (match.index ?? 0) + match[0].length + 40);
    const snippet = text.slice(start, end);

    if (!badContextRegex.test(snippet)) {
      candidates.push(val);
    }
  }

  return candidates;
}

function selectBestPrice(candidates, currentPrice, category = "") {
  if (!candidates || candidates.length === 0) {
    return { status: "unparsed", price: null };
  }

  const bounds = getCategoryPriceBounds(category);
  const numericCurrent = Number(currentPrice);
  const hasBaseline = Number.isFinite(numericCurrent) && numericCurrent > 0;
  const minAllowed = hasBaseline ? numericCurrent * OUTLIER_MIN_MULTIPLIER : bounds.min;
  const maxAllowed = hasBaseline ? numericCurrent * OUTLIER_MAX_MULTIPLIER : bounds.max;

  const valid = candidates.filter((p) => {
    if (p < bounds.min || p > bounds.max) return false;
    if (hasBaseline && (p < minAllowed || p > maxAllowed)) return false;
    return true;
  });

  if (valid.length > 0) {
    return { status: "ok", price: valid[0] };
  }

  const candidate = candidates[0];
  const reason =
    candidate < bounds.min || candidate > bounds.max
      ? `outside category bounds ($${bounds.min}–$${bounds.max})`
      : `outside ${OUTLIER_MIN_MULTIPLIER}x–${OUTLIER_MAX_MULTIPLIER.toFixed(2)}x baseline ($${minAllowed.toFixed(2)}–$${maxAllowed.toFixed(2)})`;

  return {
    status: "outlier",
    price: null,
    candidate,
    reason,
  };
}

function extractPriceFromHtml(html, currentPrice, category = "") {
  const jsonLdCandidates = extractJsonLdPrices(html, currentPrice);
  const jsonPick = selectBestPrice(jsonLdCandidates, currentPrice, category);
  if (jsonPick.status === "ok") return jsonPick;

  const scriptCandidates = extractEmbeddedScriptPrices(html, currentPrice);
  const scriptPick = selectBestPrice(scriptCandidates, currentPrice, category);
  if (scriptPick.status === "ok") return scriptPick;

  const textCandidates = extractHtmlTextPrices(html, currentPrice);
  const textPick = selectBestPrice(textCandidates, currentPrice, category);
  if (textPick.status === "ok") return textPick;

  const firstOutlierPick = [jsonPick, scriptPick, textPick].find(
    (pick) => pick.status === "outlier"
  );

  if (firstOutlierPick) {
    return firstOutlierPick;
  }

  return { status: "unparsed", price: null };
}

function isRetryableError(err) {
  const msg = String(err?.message || "");
  return (
    err?.name === "TimeoutError" ||
    msg.includes("HTTP 429") ||
    msg.includes("HTTP 500") ||
    msg.includes("HTTP 502") ||
    msg.includes("HTTP 503") ||
    msg.includes("HTTP 504")
  );
}

// Share the fetch (including bounded retries), never a row's price decision.
const pages = new Map();
async function fetchPageHtml(targetUrl, renderJs = false) {
  if (!isRetailProductUrl(targetUrl)) throw new Error("Unsupported retailer product URL");
  const key = JSON.stringify([targetUrl, renderJs]);
  if (!pages.has(key)) pages.set(key, requestPageHtml(targetUrl, renderJs));
  return pages.get(key);
}

async function requestPageHtml(targetUrl, renderJs) {
  const fetchUrl = SCRAPER_API_KEY
    ? `https://api.scraperapi.com?api_key=${encodeURIComponent(SCRAPER_API_KEY)}&url=${encodeURIComponent(targetUrl)}${renderJs ? "&render=true" : ""}`
    : targetUrl;

  let lastErr;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await fetch(fetchUrl, {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        headers: SCRAPER_API_KEY
          ? {}
          : {
              "User-Agent":
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
            },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      return await response.text();
    } catch (err) {
      lastErr = err;
      if (attempt < MAX_RETRIES && isRetryableError(err)) {
        await sleep(2000 * (attempt + 1));
        continue;
      }
      throw err;
    }
  }

  throw lastErr;
}

function auditPageTitle(row, title) {
  if (!title) return;
  const lowerTitle = title.toLowerCase();
  if (
    lowerTitle.includes("page not found") ||
    lowerTitle.includes("404") ||
    lowerTitle.includes("access denied") ||
    lowerTitle.includes("robot")
  ) {
    report.urlAudits.push({
      id: row.id,
      state: row.state,
      material: row.material_name,
      reason: `Suspicious page title: "${title}"`,
    });
  }
}

async function evaluateUrlCandidate(url, row) {
  if (!url || !isRetailProductUrl(url)) {
    return { status: "invalid", reason: "Missing or generic URL" };
  }

  let html = await fetchPageHtml(url, false);
  let title = extractTitle(html);
  auditPageTitle(row, title);

  const oosReason = detectOutOfStock(html);
  if (oosReason) {
    return { status: "out_of_stock", reason: oosReason, title };
  }

  let parsed = extractPriceFromHtml(html, row.unit_price, row.category);
  if (parsed.status === "unparsed" && SCRAPER_API_KEY && ENABLE_JS_RENDER_FALLBACK) {
    html = await fetchPageHtml(url, true);
    title = extractTitle(html);
    parsed = extractPriceFromHtml(html, row.unit_price, row.category);
  }

  return { ...parsed, title };
}

async function processRow(row) {
  const label = `"${row.material_name}" (${row.state || "US"})`;
  const nowIso = new Date().toISOString();

  if (!row.source_url || !isRetailProductUrl(row.source_url)) {
    report.urlAudits.push({
      id: row.id,
      state: row.state,
      material: row.material_name,
      reason: row.source_url ? `Generic/category URL: ${row.source_url}` : "Missing source_url",
    });
    console.log(`~ Skipping invalid URL for ${label}`);
    return;
  }

  try {
    let result = await evaluateUrlCandidate(row.source_url, row);
    let primaryOutOfStock = result.status === "out_of_stock";
    let usedBackup = false;

    if (primaryOutOfStock) {
      report.outOfStock.push({
        id: row.id,
        state: row.state,
        material: row.material_name,
        reason: result.reason,
        hasBackup: Boolean(isRetailProductUrl(row.backup_url) && row.backup_url !== row.source_url),
      });
      console.log(`📦 Out of stock on primary URL for ${label}: ${result.reason}`);
    }

    // Fall back to distinct backup_url if primary is OOS or unparsed
    const hasDistinctBackup =
      row.backup_url &&
      row.backup_url.trim() !== row.source_url.trim() &&
      isRetailProductUrl(row.backup_url);

    if ((primaryOutOfStock || result.status === "unparsed") && hasDistinctBackup) {
      try {
        const backupResult = await evaluateUrlCandidate(row.backup_url, row);
        if (backupResult.status === "ok") {
          result = backupResult;
          usedBackup = true;
        }
      } catch (backupErr) {
        console.log(`⚠ Backup fetch failed for ${label}: ${backupErr.message}`);
      }
    }

    if (result.status === "ok" && typeof result.price === "number") {
      const oldPrice = row.unit_price;
      const newPrice = Number(result.price.toFixed(2));
      const newBfPrice = calculateNominalPricePerBf(
        newPrice,
        row.dimensions,
        row.pricing_unit,
        row.material_name
      );

      const patch = {
        unit_price: newPrice,
        price_per_board_foot: newBfPrice,
        updated_at: nowIso,
        stock_status: primaryOutOfStock ? "out_of_stock" : "in_stock",
        stock_note: primaryOutOfStock
          ? "Primary listing out of stock — priced via backup store"
          : null,
      };
      if (Object.prototype.hasOwnProperty.call(row, "outlier_flagged")) {
        patch.outlier_flagged = false;
      }

      const { error: updateError } = await supabase
        .from("lumber_prices")
        .update(patch)
        .eq("id", row.id);

      if (updateError) {
        throw new Error(`Supabase update error: ${updateError.message}`);
      }

      report.updated.push({
        id: row.id,
        state: row.state,
        material: row.material_name,
        oldPrice,
        newPrice,
        newBfPrice,
        usedBackup,
      });

      const bfLabel = newBfPrice !== null ? ` ($${newBfPrice.toFixed(2)}/BF)` : "";
      const viaLabel = usedBackup ? " [via backup]" : "";
      console.log(`✓ Updated ${label}: $${oldPrice ?? "N/A"} -> $${newPrice}${bfLabel}${viaLabel}`);
    } else if (primaryOutOfStock) {
      await supabase
        .from("lumber_prices")
        .update({
          stock_status: "out_of_stock",
          stock_note: "Out of stock online",
          updated_at: nowIso,
        })
        .eq("id", row.id);
    } else if (result.status === "outlier") {
      if (Object.prototype.hasOwnProperty.call(row, "outlier_flagged")) {
        const { error: flagError } = await supabase
          .from("lumber_prices")
          .update({
            outlier_flagged: true,
            updated_at: nowIso,
          })
          .eq("id", row.id);
        if (flagError) {
          console.log(`⚠ Could not set outlier_flagged for ${label}: ${flagError.message}`);
        }
      }
      report.outlier_flagged.push({
        id: row.id,
        state: row.state,
        category: row.category || "Uncategorized",
        material: row.material_name,
        currentPrice: row.unit_price,
        candidatePrice: result.candidate,
        reason: result.reason || "outside allowed bounds",
      });
      console.log(
        `⚠ Outlier flagged for ${label}: candidate $${result.candidate} vs current $${row.unit_price ?? "N/A"} (${result.reason || "outside allowed bounds"}) — keeping $${row.unit_price ?? "N/A"}`
      );
    } else {
      report.unparsed.push({
        id: row.id,
        state: row.state,
        material: row.material_name,
        currentPrice: row.unit_price,
        title: result.title || "No title",
      });
      console.log(`⚠ Could not parse price for ${label} — keeping $${row.unit_price ?? "N/A"}`);
    }
  } catch (err) {
    const msg =
      err.name === "TimeoutError" ? `Timeout after ${REQUEST_TIMEOUT_MS / 1000}s` : err.message;
    report.failed.push({
      id: row.id,
      state: row.state,
      material: row.material_name,
      error: msg,
    });
    console.log(`✕ Failed for ${label}: ${msg}`);
  } finally {
    if (REQUEST_DELAY_MS > 0) {
      await sleep(REQUEST_DELAY_MS);
    }
  }
}

async function runWithConcurrency(items, limit, worker) {
  let index = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const currentIndex = index++;
      if (currentIndex >= items.length) break;
      await worker(items[currentIndex]);
    }
  });
  await Promise.all(workers);
}

async function sendWebhookIfNeeded() {
  if (!WEBHOOK_URL || report.outOfStock.length === 0) return;
  try {
    const lines = report.outOfStock.map(
      (i) => `- ${i.material} (${i.state || "US"}): ${i.reason}`
    );
    await fetch(WEBHOOK_URL, {
      method: "POST",
      signal: AbortSignal.timeout(10000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: `**BoardfootIndex Out-of-Stock Alert (${report.outOfStock.length} items)**\n${lines.join("\n")}`,
      }),
    });
  } catch (err) {
    console.log(`⚠ Webhook notification failed: ${err.message}`);
  }
}

function writeStepSummary() {
  if (!process.env.GITHUB_STEP_SUMMARY) return;

  const lines = [
    "## BoardfootIndex Price Bot Report",
    "",
    "| Status | Count |",
    "| --- | ---: |",
    `| Updated (with Nominal $/BF & Timestamp) | ${report.updated.length} |`,
    `| Out of Stock Detected | ${report.outOfStock.length} |`,
    `| Outliers Flagged (Kept Current) | ${report.outlier_flagged.length} |`,
    `| Unparsed (Kept Current) | ${report.unparsed.length} |`,
    `| URL / Title Audits Needed | ${report.urlAudits.length} |`,
    `| Fetch / DB Errors | ${report.failed.length} |`,
    "",
  ];

  if (report.outOfStock.length > 0) {
    lines.push("### Out of Stock Alerts", "");
    for (const item of report.outOfStock) {
      lines.push(
        `- **${item.material}** (${item.state || "US"}): ${item.reason} (${item.hasBackup ? "Backup URL checked" : "No backup URL"})`
      );
    }
    lines.push("");
  }

  if (report.outlier_flagged.length > 0) {
    lines.push("### Outlier Prices Flagged (`outlier_flagged`)", "");
    for (const item of report.outlier_flagged) {
      lines.push(
        `- **${item.material}** (${item.state || "US"}, ${item.category}): kept **$${item.currentPrice ?? "N/A"}**, flagged candidate **$${item.candidatePrice}** — *${item.reason}*`
      );
    }
    lines.push("");
  }

  if (report.urlAudits.length > 0) {
    lines.push("### URL & Page Audits", "");
    for (const item of report.urlAudits) {
      lines.push(`- **${item.material}** (${item.state || "US"}): ${item.reason} (\`${item.id}\`)`);
    }
    lines.push("");
  }

  if (report.unparsed.length > 0) {
    lines.push("### Unparsed Rows", "");
    for (const item of report.unparsed) {
      lines.push(
        `- **${item.material}** (${item.state || "US"}): kept **$${item.currentPrice ?? "N/A"}** — *${item.title}*`
      );
    }
    lines.push("");
  }

  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n"));
}

async function main() {
  console.log("Fetching lumber catalog from Supabase...");
  const { data: rows, error } = await supabase
    .from("lumber_prices")
    .select("*")
    .order("state", { ascending: true })
    .order("material_name", { ascending: true });

  if (error) {
    console.error("Failed to fetch lumber_prices:", error.message);
    process.exit(1);
  }

  const catalog = (rows || []).filter((r) => isRetailProductUrl(r.source_url));
  console.log(`Found ${catalog.length} eligible retailer rows out of ${rows?.length ?? 0}.`);

  await runWithConcurrency(catalog, CONCURRENCY, processRow);
  await sendWebhookIfNeeded();
  writeStepSummary();

  console.log(
    `Done. Updated: ${report.updated.length}, OOS: ${report.outOfStock.length}, Outlier Flagged: ${report.outlier_flagged.length}, Unparsed: ${report.unparsed.length}, Audits: ${report.urlAudits.length}, Failed: ${report.failed.length}`
  );
}

main();
