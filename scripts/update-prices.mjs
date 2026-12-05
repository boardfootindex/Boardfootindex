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

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

const report = {
  updated: [],
  outliers: [],
  outOfStock: [],
  unparsed: [],
  urlAudits: [],
  failed: [],
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isGenericOrCategoryUrl(url = "") {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.toLowerCase();
    if (!path || path === "/") return true;
    if (/^\/(b|c|s|pl|browse|category|categories|search)\b/.test(path)) return true;
    return false;
  } catch {
    return true;
  }
}

function extractTitle(html = "") {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match ? match[1].replace(/\s+/g, " ").trim() : "";
}

function isValidPriceCandidate(num) {
  return Number.isFinite(num) && num >= 1 && num <= 2000 && !BLOCKED_DECOY_PRICES.has(num);
}

function calculateNominalPricePerBf(unitPrice, dimensions = "", pricingUnit = "", materialName = "") {
  if (!Number.isFinite(unitPrice) || unitPrice <= 0) return null;

  const unit = String(pricingUnit || "").toLowerCase();
  const name = String(materialName || "").toLowerCase();
  if (
    unit === "per_sheet" ||
    /plywood|osb|mdf|panel|subfloor|lvl/i.test(name)
  ) {
    return null;
  }

  const dim = String(dimensions || "").trim();
  const match = dim.match(/^(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)/i);
  if (!match) return null;

  const thicknessIn = Number.parseFloat(match[1]);
  const widthIn = Number.parseFloat(match[2]);
  const lengthFt = Number.parseFloat(match[3]);
  const boardFeet = (thicknessIn * widthIn * lengthFt) / 12;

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

function extractJsonLdPrices(html = "") {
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
            if (isValidPriceCandidate(num)) {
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

function extractEmbeddedScriptPrices(html = "") {
  const prices = [];
  const scriptMatches = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];

  const priceKeyRegex =
    /"(?:price|salePrice|sellingPrice|unitPrice|finalPrice|regularPrice|offerPrice|value)"\s*:\s*"?\$?\s*(\d{1,4}(?:\.\d{1,2})?)"?/gi;

  for (const scriptMatch of scriptMatches) {
    const content = scriptMatch[1];
    if (!content || content.length < 20) continue;

    for (const match of content.matchAll(priceKeyRegex)) {
      const num = Number.parseFloat(match[1]);
      if (isValidPriceCandidate(num)) {
        prices.push(num);
      }
    }
  }

  return prices;
}

function extractHtmlTextPrices(html = "") {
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
    if (!isValidPriceCandidate(val)) continue;

    const start = Math.max(0, (match.index ?? 0) - 40);
    const end = Math.min(text.length, (match.index ?? 0) + match[0].length + 40);
    const snippet = text.slice(start, end);

    if (!badContextRegex.test(snippet)) {
      candidates.push(val);
    }
  }

  return candidates;
}

function selectBestPrice(candidates, currentPrice) {
  if (!candidates || candidates.length === 0) {
    return { status: "unparsed", price: null };
  }

  const numericCurrent = Number(currentPrice);
  if (Number.isFinite(numericCurrent) && numericCurrent > 0) {
    const withinRange = candidates.filter(
      (p) => p >= numericCurrent * 0.65 && p <= numericCurrent * 1.5
    );
    if (withinRange.length > 0) {
      return { status: "ok", price: withinRange[0] };
    }
    return {
      status: "outlier",
      price: null,
      candidate: candidates[0],
    };
  }

  return { status: "ok", price: candidates[0] };
}

function extractPriceFromHtml(html, currentPrice) {
  const jsonLdCandidates = extractJsonLdPrices(html);
  if (jsonLdCandidates.length > 0) {
    const jsonPick = selectBestPrice(jsonLdCandidates, currentPrice);
    if (jsonPick.status === "ok") return jsonPick;
  }

  const scriptCandidates = extractEmbeddedScriptPrices(html);
  if (scriptCandidates.length > 0) {
    const scriptPick = selectBestPrice(scriptCandidates, currentPrice);
    if (scriptPick.status === "ok") return scriptPick;
  }

  const textCandidates = extractHtmlTextPrices(html);
  const textPick = selectBestPrice(textCandidates, currentPrice);
  if (textPick.status === "ok") return textPick;

  const firstOutlier =
    jsonLdCandidates[0] ?? scriptCandidates[0] ?? textCandidates[0] ?? null;

  if (firstOutlier !== null) {
    return {
      status: "outlier",
      price: null,
      candidate: firstOutlier,
    };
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

async function fetchPageHtml(targetUrl, renderJs = false) {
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
  if (!url || isGenericOrCategoryUrl(url)) {
    return { status: "invalid", reason: "Missing or generic URL" };
  }

  let html = await fetchPageHtml(url, false);
  let title = extractTitle(html);
  auditPageTitle(row, title);

  const oosReason = detectOutOfStock(html);
  if (oosReason) {
    return { status: "out_of_stock", reason: oosReason, title };
  }

  let parsed = extractPriceFromHtml(html, row.unit_price);
  if (parsed.status === "unparsed" && SCRAPER_API_KEY && ENABLE_JS_RENDER_FALLBACK) {
    html = await fetchPageHtml(url, true);
    title = extractTitle(html);
    parsed = extractPriceFromHtml(html, row.unit_price);
  }

  return { ...parsed, title };
}

async function processRow(row) {
  const label = `"${row.material_name}" (${row.state || "US"})`;
  const nowIso = new Date().toISOString();

  if (!row.source_url || isGenericOrCategoryUrl(row.source_url)) {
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
        hasBackup: Boolean(row.backup_url && row.backup_url !== row.source_url),
      });
      console.log(`📦 Out of stock on primary URL for ${label}: ${result.reason}`);
    }

    // Fall back to distinct backup_url if primary is OOS or unparsed
    const hasDistinctBackup =
      row.backup_url &&
      row.backup_url.trim() !== row.source_url.trim() &&
      !isGenericOrCategoryUrl(row.backup_url);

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
      report.outliers.push({
        id: row.id,
        state: row.state,
        material: row.material_name,
        currentPrice: row.unit_price,
        candidatePrice: result.candidate,
      });
      console.log(
        `⚠ Outlier rejected for ${label}: candidate $${result.candidate} vs current $${row.unit_price} (keeping $${row.unit_price})`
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
    `| Outliers Rejected (Kept Current) | ${report.outliers.length} |`,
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

  if (report.outliers.length > 0) {
    lines.push("### Outlier Prices Rejected", "");
    for (const item of report.outliers) {
      lines.push(
        `- **${item.material}** (${item.state || "US"}): kept **$${item.currentPrice}**, ignored candidate **$${item.candidatePrice}**`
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
    .select("id, state, material_name, dimensions, unit_price, pricing_unit, source_url, backup_url")
    .order("state", { ascending: true })
    .order("material_name", { ascending: true });

  if (error) {
    console.error("Failed to fetch lumber_prices:", error.message);
    process.exit(1);
  }

  const catalog = (rows || []).filter((r) => Boolean(r.source_url));
  console.log(`Found ${catalog.length} rows with source URLs.`);

  await runWithConcurrency(catalog, CONCURRENCY, processRow);
  await sendWebhookIfNeeded();
  writeStepSummary();

  console.log(
    `Done. Updated: ${report.updated.length}, OOS: ${report.outOfStock.length}, Outliers: ${report.outliers.length}, Unparsed: ${report.unparsed.length}, Audits: ${report.urlAudits.length}, Failed: ${report.failed.length}`
  );
}

main();
