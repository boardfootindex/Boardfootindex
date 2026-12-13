# BoardfootIndex.com — Code History & Scoped Change Log

## 2026-12-12 — Tighten Decoy & Outlier Guardrails (`scripts/update-prices.mjs`, Issue #1)

### Scope
- **In-Scope:** [scripts/update-prices.mjs](../scripts/update-prices.mjs) (decoy price filtering, category sanity bounds, multiplier bounds, `outlier_flagged` reporting/flagging, and `select("*")` schema-safe fetch) and [docs/code-history.md](./code-history.md).
- **Standing Rules Applied:** [ANTIGRAVITY.md](../ANTIGRAVITY.md) (strict scoping, inspect existing files/schemas first, preserve weekly schedule and rate-limit/decoy guardrails, no live scrape / no Supabase mutations).

### What Changed & Why
1. **Baseline-aware decoy filtering (`BLOCKED_DECOY_PRICES`, `DECOY_BASELINE_TOLERANCE_PCT`, `isBlockedDecoyPrice`, `isValidPriceCandidate`):**
   - **Why:** Recurring false-positive promo/banner/shipping thresholds (`5`, `10`, `45`, `99`, `100`, `299`) must stay blocked while avoiding false rejection when an item's existing verified positive baseline legitimately sits right at one of those values (e.g., a `$44.50` sheet updating to `$45.00`).
   - **Change:** Preserved `BLOCKED_DECOY_PRICES = new Set([5, 10, 45, 99, 100, 299])` and added `isBlockedDecoyPrice(num, currentPrice)` with a strict `±5%` (`DECOY_BASELINE_TOLERANCE_PCT = 0.05`) tolerance against a positive `currentPrice`, passing `currentPrice` through `extractJsonLdPrices`, `extractEmbeddedScriptPrices`, and `extractHtmlTextPrices`.
2. **Tight multiplier + category min/max sanity bounds & `outlier_flagged` (`OUTLIER_MIN_MULTIPLIER`, `OUTLIER_MAX_MULTIPLIER`, `CATEGORY_PRICE_BOUNDS`, `DEFAULT_PRICE_BOUNDS`, `getCategoryPriceBounds`, `selectBestPrice`, `processRow`):**
   - **Why:** Previously, rows without a positive baseline fell back to a wide `$1–$2000` range, allowing promo fragments or multi-unit pallet/bundle prices to overwrite `unit_price`, and outliers were not flagged in `outlier_flagged`.
   - **Change:** Named `OUTLIER_MIN_MULTIPLIER = 0.65` and `OUTLIER_MAX_MULTIPLIER = 1.5`, added `CATEGORY_PRICE_BOUNDS` (with `DEFAULT_PRICE_BOUNDS = { min: 2, max: 450 }`), switched `main()` to `.select("*")` so `category` (and `outlier_flagged` when present on the table) are available safely, updated `selectBestPrice` to enforce both category and `0.65x–1.50x` bounds with an explicit rejection `reason`, renamed `report.outliers` to `report.outlier_flagged`, updated `$GITHUB_STEP_SUMMARY` and console logs, and guarded optional Supabase `outlier_flagged` flag updates (`true` on outlier without overwriting `unit_price`; `false` on valid update) behind `Object.prototype.hasOwnProperty.call(row, "outlier_flagged")`.

### What Stayed Untouched (Do-Not-Touch Boundaries)
- Rate-limit and reliability settings in `scripts/update-prices.mjs`: `CONCURRENCY = 1`, `REQUEST_DELAY_MS = 1200`, `REQUEST_TIMEOUT_MS = 30000`, `MAX_RETRIES = 2`, `isRetryableError` (`429`/timeout/5xx retries), `calculateNominalPricePerBf` (nominal `$/BF` recalculation), `updated_at` stamping, `sendWebhookIfNeeded`, and `$GITHUB_STEP_SUMMARY` generation.
- `.github/workflows/update-prices.yml` (weekly Monday cron schedule untouched).
- `index.html`, `georgia/index.html`, and all other frontend/static files.
- Live Supabase data and ScraperAPI credits (no live scrape executed).

---

## 2026-12-12 — Fix Board-Foot Calculation, Unit Labels, and Category Filters (`index.html`)

### Scope
- **In-Scope:** [index.html](../index.html) (`getItemBf`, dimension/unit helpers, `renderPricesTable`, `renderCategoryPills`, `getVisiblePool`, `getEstimatorPool`, `populateEstimatorDropdown`, `addCatalogToTakeoff`, `getTakeoffSnapshot`, `renderTakeoff`, `populatePrintSheet`, `#category-pills` markup and delegated listener) and [docs/code-history.md](./code-history.md).
- **Standing Rules Applied:** [ANTIGRAVITY.md](../ANTIGRAVITY.md) (strict scoping, accurate separation of `$/BF` / `Per Sheet` / `Per Piece` / `Quote / Pending`, static HTML crawlability, browser verification at `1440x900` and `390x844`).

### What Changed & Why
1. **Board-foot calculation (`getItemBf` + `isSheetGood`, `parseDimPart`, `parseDimensionsToBf`, `isDirectPerBf`):**
   - **Why:** Live Supabase `lumber_prices` rows lacked populated `bf_per_unit`/`board_feet` fields, causing `getItemBf(item)` to return `0` and the Project Takeoff Estimator and cut-list preview to calculate `0.00 BF` for all materials.
   - **Change:** `getItemBf(item)` now returns `0` immediately for sheet goods (`isSheetGood`), uses positive `bf_per_unit`/`board_feet` when present, falls back to parsing `item.dimensions` (stripping parenthetical notes like `(3/4 actual)` and supporting integers, decimals, fractions, mixed fractions like `1-3/4×9-1/2×16`, and `x`/`×` separators) with `(T * W * L_ft) / 12`, and returns `1` for direct per-BF quarter-sawn (`4/4`+) or explicitly `per_bf` items. `isSheetGood` also avoids misclassifying dimensional `Trim & Paneling` boards (e.g., `1x6x8` `Pine Tongue & Groove Paneling`) as sheet goods even if a legacy `pricing_unit` is `per_sheet`.
2. **Accurate unit labeling (`renderPricesTable`, `getTakeoffSnapshot`, `renderTakeoff`, `populatePrintSheet`):**
   - **Why:** Previously, `item.unit_type === 'sheet' || bfNum <= 0` in `renderPricesTable()` and `lineBf > 0 ? ... : 'Sheet'` in `populatePrintSheet()` mislabeled all dimensional lumber, beams, posts, trim, and `$0.00` hardwood rows as `"Per Sheet"` / `"Sheet"`.
   - **Change:** Separated unit display cleanly across table rows, takeoff lines, cut-list text snapshots, and print-sheet rows:
     - `priceNum <= 0` → `"Quote / Pending"` (in both price and `$/BF` cells; never `"Per Sheet"` or `"$0.00/BF"`).
     - Sheet goods only → `"Per Sheet"`.
     - Direct per-BF items or items with `bfNum > 0` (or stored `price_per_board_foot > 0`) → `"$X.XX/BF"` in table and `"X.XX BF"` in takeoff/print rows.
     - Non-sheet items without calculable BF → `"Per Piece"`.
3. **Category filters & estimator dropdown decoupling (`#category-pills`, `renderCategoryPills`, `normalizeCategoryKey`, `getVisiblePool`, `getEstimatorPool`, `populateEstimatorDropdown`, `addCatalogToTakeoff`):**
   - **Why:** The hardcoded `"Cabinet Plywood"` pill failed strict equality against live `"Cabinet Plywood & Sheet"` rows (returning 0 rows and emptying the estimator dropdown), `"Hardwood Lumber"` had no filter pill, and `populateEstimatorDropdown()` depended on table-filtered `getVisiblePool()`.
   - **Change:** Added `"Cabinet Plywood & Sheet"` and `"Hardwood Lumber"` to static markup, added `renderCategoryPills()` to dynamically sync pills from `catalogItems` with alias normalization between `"Cabinet Plywood"` and `"Cabinet Plywood & Sheet"`, switched `#category-pills` to a single delegated click handler that only re-renders the price table, and added `getEstimatorPool()` (pulling from all valid priced `catalogItems` without table category/search filtering) so filtering the table never empties the estimator `<select>`.

### What Stayed Untouched (Do-Not-Touch Boundaries)
- `#sync-status-pill` markup and Supabase verification-date update logic.
- Interactive US map (`#map-wrapper`, `#us-map-container`, `renderUsMap`, `STATE_TO_REGION`, `STATE_NAMES`) and `#region-pills` / `selectRegion()`.
- `send-cutlist` and `price_alerts` modals and submission logic (`CUTLIST_DELIVERY_ENDPOINT`, `sendCutlistBackground`, `handleCutlistSubmit`, `handleAlertsSubmit`).
- Google Analytics (GA4 `gtag.js`) tracking script.
- Footer markup and disclosure drawers (`drawer-methodology`, `drawer-affiliate`, `drawer-disclaimer`).
- All other repository files (`scripts/update-prices.mjs`, `georgia/`, `sitemap.xml`, `robots.txt`, `404.html`, assets).
