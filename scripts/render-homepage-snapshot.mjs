import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_INDEX_PATH = path.resolve(__dirname, "..", "index.html");

const START_MARKER = "<!-- SNAPSHOT_ROWS_START -->";
const END_MARKER = "<!-- SNAPSHOT_ROWS_END -->";

function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function isSafeUrl(url) {
  return /^https?:\/\//i.test(String(url || "").trim());
}

function getItemPrice(item) {
  if (!item) return null;
  const candidates = [item.unit_price, item.price, item.current_price];
  for (const val of candidates) {
    if (val !== undefined && val !== null && val !== "") {
      const num = Number(val);
      if (Number.isFinite(num) && num > 0) return num;
    }
  }
  return null;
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

function isSheetGood(item) {
  if (!item) return false;
  const unit = String(item.pricing_unit || item.unit_type || "").trim().toLowerCase();
  if (unit === "sheet" || unit === "per_sheet") {
    return true;
  }
  const cat = String(item.category || "").toLowerCase();
  if (/plywood|sheathing|subfloor|sheet/.test(cat)) return true;
  const name = String(item.material_name || "").toLowerCase();
  if (/\b(plywood|osb|mdf|subfloor|sheathing|panel)\b/.test(name)) return true;
  return false;
}

function isDirectPerBf(item) {
  if (!item || isSheetGood(item)) return false;
  const pricingUnit = String(item.pricing_unit || "").trim().toLowerCase();
  const unitType = String(item.unit_type || "").trim().toLowerCase();
  if (
    /^(per_?bf|board_?foot|board_?feet|\$\/bf)$/.test(pricingUnit) ||
    /^(per_?bf|board_?foot|board_?feet|\$\/bf)$/.test(unitType)
  ) {
    return true;
  }
  const hasPieceBf =
    Number(item.bf_per_unit) > 0 ||
    Number(item.board_feet) > 0 ||
    parseDimensionsToBf(item.dimensions) > 0;
  if (!hasPieceBf && (pricingUnit === "bf" || unitType === "bf")) return true;
  const cat = String(item.category || "").toLowerCase();
  const cleanDims = String(item.dimensions || "").replace(/\([^)]*\)/g, " ");
  if (!hasPieceBf && cat.includes("hardwood") && /\b(?:[4-9]|1[0-6])\/4\b/.test(cleanDims)) {
    return true;
  }
  return false;
}

function getItemBf(item) {
  if (!item || isSheetGood(item)) return 0;
  const raw = item.bf_per_unit ?? item.board_feet;
  if (raw !== undefined && raw !== null && raw !== "") {
    const num = Number(raw);
    if (Number.isFinite(num) && num > 0) return num;
  }
  const parsed = parseDimensionsToBf(item.dimensions);
  if (parsed > 0) return parsed;
  if (isDirectPerBf(item)) return 1;
  return 0;
}

function renderRowHtml(item) {
  const priceNum = getItemPrice(item);
  const validPrice = Number.isFinite(priceNum) && priceNum > 0;
  const sheet = isSheetGood(item);
  const directBf = isDirectPerBf(item);
  const bfNum = getItemBf(item);
  const storedBfPrice = Number(item.price_per_board_foot);
  const priceText = !validPrice ? "Quote / Pending" : `$${priceNum.toFixed(2)}`;

  let bfText;
  if (!validPrice) {
    bfText = "Quote / Pending";
  } else if (sheet) {
    bfText = "Per Sheet";
  } else if (directBf) {
    bfText = `$${priceNum.toFixed(2)}/BF`;
  } else if (bfNum > 0) {
    bfText = `$${(priceNum / bfNum).toFixed(2)}/BF`;
  } else if (Number.isFinite(storedBfPrice) && storedBfPrice > 0) {
    bfText = `$${storedBfPrice.toFixed(2)}/BF`;
  } else {
    bfText = "Per Piece";
  }

  const isOos = item.stock_status === "out_of_stock";
  const primaryUrl = isSafeUrl(item.source_url) ? item.source_url : "#";
  const backupUrl = isSafeUrl(item.backup_url) ? item.backup_url : "";
  const showBackup = backupUrl && backupUrl !== item.source_url;

  const trClass = isOos ? ' class="oos-row"' : "";
  const oosBadge = isOos ? '<span class="oos-badge">Out of Stock</span>' : "";
  const linkClass = isOos ? ' class="strike-link"' : "";
  const backupAnchor = showBackup
    ? ` <a href="${escapeHtml(backupUrl)}" target="_blank" rel="noopener noreferrer" class="alt-link">Alternative &#8599;</a>`
    : "";

  return [
    `              <tr${trClass}>`,
    `                <td><strong>${escapeHtml(item.material_name)}</strong>${oosBadge}</td>`,
    `                <td>${escapeHtml(item.category || "")}</td>`,
    `                <td>${escapeHtml(item.dimensions || "-")}</td>`,
    `                <td class="price-val">${priceText}</td>`,
    `                <td>${bfText}</td>`,
    `                <td><a href="${escapeHtml(primaryUrl)}" target="_blank" rel="noopener noreferrer"${linkClass}>${escapeHtml(item.source_name || "Retailer")} &#8599;</a>${backupAnchor}</td>`,
    `              </tr>`,
  ].join("\n");
}

function parseArgs(argv) {
  const opts = { input: null, indexPath: DEFAULT_INDEX_PATH, check: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--input" && argv[i + 1]) {
      opts.input = argv[++i];
    } else if (argv[i] === "--index" && argv[i + 1]) {
      opts.indexPath = path.resolve(argv[++i]);
    } else if (argv[i] === "--check") {
      opts.check = true;
    }
  }
  return opts;
}

function extractPublicSupabaseConfig(indexHtml) {
  const urlMatch = indexHtml.match(/const\s+SUPABASE_URL\s*=\s*['"]([^'"]+)['"]/);
  const keyMatch = indexHtml.match(/const\s+SUPABASE_ANON_KEY\s*=\s*['"]([^'"]+)['"]/);
  return {
    url: urlMatch ? urlMatch[1] : "",
    key: keyMatch ? keyMatch[1] : "",
  };
}

async function loadRows(opts, indexHtml) {
  if (opts.input) {
    const raw = fs.readFileSync(path.resolve(opts.input), "utf8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      throw new Error("--input JSON must contain an array of lumber_prices rows");
    }
    return parsed;
  }

  const fallbackCfg = extractPublicSupabaseConfig(indexHtml);
  const supabaseUrl = process.env.SUPABASE_URL || fallbackCfg.url;
  const supabaseKey =
    process.env.SUPABASE_ANON_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    fallbackCfg.key;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_ANON_KEY/SUPABASE_SERVICE_ROLE_KEY");
  }

  const endpoint = `${supabaseUrl.replace(/\/+$/, "")}/rest/v1/lumber_prices?select=*`;
  const res = await fetch(endpoint, {
    headers: {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    throw new Error(`Supabase REST fetch failed: HTTP ${res.status} ${res.statusText}`);
  }

  const data = await res.json();
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error("Supabase returned 0 rows from public.lumber_prices; refusing to clear snapshot");
  }
  return data;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const originalHtml = fs.readFileSync(opts.indexPath, "utf8");
  const eol = originalHtml.includes("\r\n") ? "\r\n" : "\n";

  const startIdx = originalHtml.indexOf(START_MARKER);
  const endIdx = originalHtml.indexOf(END_MARKER);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(
      `Snapshot markers ${START_MARKER} ... ${END_MARKER} not found in ${opts.indexPath}`
    );
  }

  const rows = await loadRows(opts, originalHtml);
  const sorted = [...rows].sort((a, b) => {
    const byName = String(a.material_name || "").localeCompare(String(b.material_name || ""));
    if (byName !== 0) return byName;
    const byDims = String(a.dimensions || "").localeCompare(String(b.dimensions || ""));
    if (byDims !== 0) return byDims;
    return String(a.state || a.region || "").localeCompare(String(b.state || b.region || ""));
  });

  const renderedBlock = sorted.map(renderRowHtml).join("\n");
  const replacement = `${START_MARKER}\n${renderedBlock}\n              ${END_MARKER}`.replace(
    /\n/g,
    eol
  );

  const updatedHtml =
    originalHtml.slice(0, startIdx) +
    replacement +
    originalHtml.slice(endIdx + END_MARKER.length);

  if (opts.check) {
    const changed = updatedHtml !== originalHtml;
    console.log(
      `[check] ${sorted.length} rows rendered; index.html ${changed ? "WOULD CHANGE" : "UP TO DATE"}`
    );
    return;
  }

  fs.writeFileSync(opts.indexPath, updatedHtml, "utf8");
  console.log(`Updated ${opts.indexPath} with ${sorted.length} pre-rendered lumber_prices rows.`);
}

main().catch((err) => {
  console.error("Snapshot render failed:", err.message);
  process.exit(1);
});
