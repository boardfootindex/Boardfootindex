# BoardfootIndex.com — Code History & Scoped Change Log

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
