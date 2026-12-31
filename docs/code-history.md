# BoardfootIndex.com — Code History & Scoped Change Log

## 2026-12-30 — BFI-OPT-002 Cutlist Optimizer Small Shop Mode, Guillotine Engine & Layout Comparison

### Scope
- **In-Scope:**
  - [calculators/cutlist-optimizer/engine.mjs](../calculators/cutlist-optimizer/engine.mjs) (new deterministic 128-tick guillotine cutting engine, independent cut-tree replay verifier, optimization modes, and layout comparison).
  - [calculators/cutlist-optimizer/index.html](../calculators/cutlist-optimizer/index.html) (scoped UI enhancements: optimization mode selector, side-by-side comparison cards, numbered SVG cut diagram, ordered trim vs. production cut sequence, print CSS, and deduplicated non-PII GA4 events with production-host guard).
  - [tests/cutlist-optimizer.test.mjs](../tests/cutlist-optimizer.test.mjs) (automated acceptance, regression, replay-verifier, benchmark, and GA4 guardrail tests).
  - [docs/code-history.md](./code-history.md).
- **Branch:** `bfi-opt-002-small-shop-mode` (branched from `main` at `12b1e43`; feature branch PR only — no merge or production deployment).

### What Changed & Why
1. **Deterministic Guillotine Engine & Replay Verifier (`engine.mjs`):** Preserved 128 integer ticks/inch grid with rounding disclosure, added rip-first column strips, crosscut-first row/shelf breakdown with mixed-height sub-panel optimization, and expanded guillotine free-rect split orders under bounded candidate/operation limits (`MAX_CANDIDATES=56`, `MAX_OPERATIONS=250000`). Added `verifyAndMeasurePlan()` to independently replay every trim and production cut on live parent rectangles, enforcing bounds, kerf, non-overlap, rotation/grain lock, and exact squared-tick area conservation.
2. **Optimization Modes & Regression Fix:** Implemented `Best Material Yield` (default; reusable offcut threshold `>= 6 × 6 in` and `>= 72 sq in`), `Small Shop Mode` (minimizes full-length rips, then longest production pass, then cut count and distance), and `Fewest Cuts`. Fixed the known 48×48 packing regression (4 pieces now fit on 1 sheet in both fixed and auto stock modes) and verified the Six-Cubby Cabinet acceptance test (1 sheet, 9/9 placed, 81.4% original / 82.7% usable yield, 0 full-length rips and 47.5 in longest production cut in Small Shop Mode).
3. **Scoped UI, SVG Diagram, Print View & GA4:** Replaced percentage spans with a responsive SVG diagram showing numbered cut lines, grain/rip/crosscut color coding, trim margins, and highlighted reusable offcuts, paired with an interactive side-by-side layout comparison and clean `@media print` sheet layout. Added deduplicated non-PII `cutlist_mode_selected`, `cutlist_layout_compared`, and `cutlist_layout_selected` events alongside existing `cutlist_plan_generated` and `cutlist_print_requested`, guarded to production `boardfootindex.com` hostnames.

### What Stayed Untouched (Do-Not-Touch Boundaries)
- All other calculator routes, homepage, Georgia directory, species pages, product pages, SEO metadata/canonical/JSON-LD/related-links blocks, sitemap, Supabase schemas, `scripts/update-prices.mjs`, `.github/workflows/update-prices.yml`, and `boardfootindex/boardfootindex-cbkr`.

---

## 2026-12-20 — BFI-WEB-002 Branding, Navigation, Calculator & Supplier Directory Redesign (`ED-015` / `ED-016`)

### Scope
- **In-Scope:**
  - [logo-horizontal.png](../logo-horizontal.png) (trimmed transparent canvas padding `800×320` -> `771×215`, preserving 100% of existing artwork).
  - [assets/bfi-design-system.css](../assets/bfi-design-system.css) (new shared stylesheet for approved Phase 1A–1D visual system).
  - [index.html](../index.html) (Homepage).
  - [georgia/index.html](../georgia/index.html) (Georgia Directory).
  - All 9 Georgia species pages (`georgia/{white-oak,red-oak,yellow-poplar,black-walnut,hickory,hard-maple,cherry,cypress,southern-yellow-pine}/index.html`).
  - [calculators/index.html](../calculators/index.html) (new dedicated `/calculators/` center using approved Layout 2A & verified production calculation engine).
  - [sitemap.xml](../sitemap.xml) (added `https://boardfootindex.com/calculators/`).
  - [docs/code-history.md](./code-history.md).
- **Baseline:** `main` (dedicated implementation branch `feat/bfi-web-002-site-redesign`; development-only comparison prototypes remain excluded from production branch).

### What Changed & Why
1. **Phase 1A (`Prototype C`):** Applied left-aligned `600px` desktop / `270px` mobile trimmed logo, removed regional trust badge beside logo, deployed 6 icon-and-label desktop navigation buttons (`Home`, `Find Suppliers`, `Species`, `Calculators`, `Resources`, burnt-orange `Free Price Alerts`) with `3×2` mobile grid, compact forest-green page banner with `4px` burnt-orange left accent, and removed all 4 Georgia hero stat boxes.
2. **Phase 1B (`Option 1A-Modified` & `Layout 2A`):** Applied forest-green calculator title bar, thin burnt-orange accent below title bar, white interior, and verified `28px` desktop / `24px` mobile cream (`#F7F4EE`) vertical gap below page banner (`main.container`). Built dedicated `/calculators/` center (`Lumber & Woodworking Calculators`) with top switcher buttons (`Board Foot Calculator` & `Project Takeoff Calculator`) above the full-width workspace, reusing verified production calculation logic with zero unfinished calculators or redundant status cards.
3. **Phase 1C (`Option 3A-Modified`):** Applied compact forest-green supplier headers with thin burnt-orange accent across the top, larger clickable contact pills (Google Maps, `tel:`, price-sheet links preserving all `trackMillClick` GA4 events), subtle alternating white table rows, and separate `4/4 ($/BF)` and `8/4 ($/BF)` price columns for verified Georgia hardwood yards (*The Wood Yard*, *Peach State Lumber Products Inc.*).
4. **Phase 1D (`Visitor & Supplier Acquisition`):** Moved Supplier Participation (`List Your Business — Free` & `Submit Updated Prices`) below the supplier directory and inventory/pricing content, added matching `For Suppliers` footer links, and added compact Free Price Alerts signup sections with unchecked affirmative opt-in wired into existing `openAlertsModal()` flow.

### What Stayed Untouched (Do-Not-Touch Boundaries)
- All BFI-WEB-001 mathematical and pricing corrections, verified supplier pricing/contact records, Supabase schemas/tables, `scripts/update-prices.mjs`, `scripts/render-homepage-snapshot.mjs`, `.github/workflows/update-prices.yml`, `robots.txt`, `404.html`, and `boardfootindex/boardfootindex-cbkr` (strictly isolated).

---

## 2026-12-20 — BFI-WEB-001 Website Accuracy Remediation (`ED-016` / `BFI-ORG-017`)

### Scope
- **In-Scope:**
  - [index.html](../index.html)
  - [georgia/index.html](../georgia/index.html)
  - All 9 Georgia species pages: [georgia/southern-yellow-pine/index.html](../georgia/southern-yellow-pine/index.html), [georgia/cypress/index.html](../georgia/cypress/index.html), [georgia/white-oak/index.html](../georgia/white-oak/index.html), [georgia/black-walnut/index.html](../georgia/black-walnut/index.html), [georgia/red-oak/index.html](../georgia/red-oak/index.html), [georgia/yellow-poplar/index.html](../georgia/yellow-poplar/index.html), [georgia/hard-maple/index.html](../georgia/hard-maple/index.html), [georgia/hickory/index.html](../georgia/hickory/index.html), and [georgia/cherry/index.html](../georgia/cherry/index.html).
  - [scripts/update-prices.mjs](../scripts/update-prices.mjs) and [scripts/render-homepage-snapshot.mjs](../scripts/render-homepage-snapshot.mjs).
  - [docs/code-history.md](./code-history.md).
- **Baseline:** `3849c6b` (dedicated feature branch `bfi-web-001/website-accuracy-remediation`).

### What Changed & Why
1. **`DEF-01` (SYP Nominal Board-Foot Calculations):** Corrected `2x4x8` and `2x6x8` nominal presets in `georgia/southern-yellow-pine/index.html` from `1.5"` dressed thickness to `2"` nominal thickness so 6 nominal `2×4×8` studs at `$2.50/BF` compute `32.00 BF` and `$80.00`.
2. **`DEF-02` & `DEF-03` (Georgia Thickness-Specific Pricing & Species Page Sync):** Wired thickness changes in `georgia/index.html` (`syncGaBfRate`) and all 9 Georgia species pages (`sync*Thickness`) to verified 4/4 and 8/4 benchmarks (`GA_BENCHMARK_RATES` and `GA_MILL_WOODS.benchmark`), synchronized cut-list labels with selected thickness, and cleared rates for unavailable thicknesses rather than substituting 4/4 rates.
3. **`DEF-04` (Consistent Offline Pricing):** Replaced stale hardcoded `FALLBACK_ITEMS` in `index.html` with DOM-derived snapshot parsing (`extractSnapshotItemsFromDom()`), removed invented `'Dec 11, 2026'` verification date fallback, and displayed explicit offline snapshot status when Supabase is unavailable.
4. **`DEF-05` & `QA-NEW-04` (Unverified Defaults & Invalid Price Rendering):** Removed unsupported default rates in SYP, Cypress, and Georgia calculators; rejected zero, empty, negative, and nonnumeric prices across homepage, snapshot generator, and Georgia Big-Box sync (`Quote / Pending` or `Call for Quote` instead of `$0.00`/`$NaN`).
5. **`DEF-06` (Unavailable Price Sorting):** Updated `renderPricesTable()` in `index.html` so unavailable, quote-only, and pending prices sort after valid prices in both ascending and descending price sorts.
6. **`DEF-07`, `QA-NEW-01`, `QA-NEW-02` (Whole-Unit Purchase Quantities, Precision Rounding & Sheet-Only Presentation):** Added integer-scaled `calcPurchaseQty()` (eliminating floating-point ceiling drift such as `90 * 1.1` -> `99`, `100` -> `110`, `110` -> `121`) on `index.html` and `georgia/index.html`, distinguished required quantity, material allowance, and actual purchase quantity across UI, copy/email summaries, and yard-ready print sheets, preserved continuous BF for per-BF hardwood lines, and replaced misleading `0.00 BF` summaries on sheet-only takeoffs with whole-sheet purchase totals.
7. **`DEF-08` & `QA-NEW-05` (Product Classification, Dimension Parsing & Sheet-Good Detection):** Updated `scripts/update-prices.mjs` (`parseDimPart`/`parseDimensionsToBf`/`isSheetProduct`) to fix overly broad `panel`/`lvl` exclusions, support mixed and Unicode fraction dimensions, and respect explicit `sheet`/`per_sheet` units unconditionally across `index.html`, `georgia/index.html`, `scripts/update-prices.mjs`, and `scripts/render-homepage-snapshot.mjs`.
8. **`QA-NEW-03` (Big-Box Price Synchronization):** Updated `loadBigBoxStoresFromSupabase()` in `georgia/index.html` (`syncBigBoxPricesToCatalog()`) to sync valid updated Big-Box sheet prices into `GA_MILL_WOODS` while preserving material selection.
9. **`QA-NEW-06` (Business Contact Standardization):** Replaced the personal email fallback in `georgia/index.html` and all 9 Georgia species submission handlers with `Brian@BoardfootIndex.com`.
10. **Test A (Clickable Supplier Address Links):** Replaced the 7 separate `Directions ↗` links on Georgia sawmill cards in `georgia/index.html` with clickable street addresses linked to their existing Google Maps URLs, preserving `mill_directions_click` GA4 tracking, phone/website links, search/filter behavior, `PostalAddress` JSON-LD, and accessibility.

### What Stayed Untouched (Do-Not-Touch Boundaries)
- Existing site branding, layout, CSS design, unrelated copy, `robots.txt`, `sitemap.xml`, `404.html`, `.github/workflows/update-prices.yml`, production Supabase database tables/data, live scraper runs, and `boardfootindex/boardfootindex-cbkr` (strictly isolated).

---

## 2026-12-16 — Georgia Directory Data-Integrity Remediation (Contacts, Categories & Honest Verification Labels)

### Scope
- **In-Scope:**
  - [georgia/index.html](../georgia/index.html)
  - All 9 Georgia species pages: [georgia/white-oak/index.html](../georgia/white-oak/index.html), [georgia/black-walnut/index.html](../georgia/black-walnut/index.html), [georgia/yellow-poplar/index.html](../georgia/yellow-poplar/index.html), [georgia/red-oak/index.html](../georgia/red-oak/index.html), [georgia/hard-maple/index.html](../georgia/hard-maple/index.html), [georgia/cherry/index.html](../georgia/cherry/index.html), [georgia/hickory/index.html](../georgia/hickory/index.html), [georgia/cypress/index.html](../georgia/cypress/index.html), and [georgia/southern-yellow-pine/index.html](../georgia/southern-yellow-pine/index.html).
  - [docs/code-history.md](./code-history.md).
- **Standing Rules Applied:** [ANTIGRAVITY.md](../ANTIGRAVITY.md) (CEO-authorized remediation after read-only audit, honest verification separation, buyer caveats preserved, strict In-Scope vs. Do-Not-Touch boundaries, local `/browser` QA at `1440x900` and `390x844` before pushing).

### What Changed & Why
1. **Applied CEO-verified contact, address, and category corrections across `georgia/index.html` (JSON-LD `#sawmill-directory`, mill cards, Plywood Card 1, `tel:` links, Google Maps links) and all affected `georgia/<species>/index.html` pages:**
   - **Lake Country Specialty Milling:** Updated to `1201 Fairground Rd, Madison, GA 30650 · (478) 900-6455` (replacing `1491 Fairground Rd` / `(706) 342-1004`).
   - **PCW Milling:** Updated to `3501 Monroe Hwy, Bogart, GA 30622 · (678) 850-0375` (replacing `2310 Monroe Hwy` / `(706) 310-0255`).
   - **The Wood Yard:** Updated to `122 Main St, Concord, GA 30206 · (770) 468-8588` (replacing `101 Main St` / `(770) 884-0033`), including Plywood Card 1 in `georgia/index.html`.
   - **Jasper County Lumber Company:** Updated phone to `(706) 468-6444` (replacing `(478) 251-3582`), kept `262 Southern Ave, Monticello, GA 31064`, and corrected category to `Local Lumber & Building Materials Yard` (replacing `Southern Yellow Pine Sawmill`).
   - **Champion Lumber:** Preserved `(706) 468-6518` per explicit CEO directive and `22722 Hwy 83 North, Shady Dale, GA 31085`; updated category to `Softwood Sawmill (SYP) / Custom-Cut Rough Lumber`.
2. **Replaced unverified template species/pricing rows and misleading verification headings:**
   - **`georgia/index.html`:** Replaced the 8–9-row unverified template `"Stocked Species"` tables on the 5 mills without public price sheets (`Jasper County Lumber Company`, `Champion Lumber`, `Woodpecker Sawmill`, `Lake Country Specialty Milling`, `PCW Milling`) with explicit 2-row verification status blocks (`No Public Price Sheet — Call Yard/Mill`, `Stock & Price Unverified — Call Yard/Mill`) and `Call to Confirm Stock & Quote` badges; updated unverified Cypress rows on `The Wood Yard` and `Peach State Lumber Products Inc.` to `Not Indexed on Public Sheet` / `Availability & Price Unverified — Call Yard`; clarified Statewide Benchmark table headers (`Directory Yards` / `Verified Price Sheets`).
   - **All 9 `georgia/<species>/index.html` pages:** Separated `Verified Price Sheets` from `Regional Yards — Call to Confirm Stock & Quote` in `#pricing-table` and `#georgia-yards`, replaced unverified template thickness/surfacing/`Price Sheet Pending` claims on the 5 non-priced mills with `Call to Confirm`, accurate yard categories, and `Stock & Price Unverified — Call Mill/Yard` (and `No Public Price Sheet — Call Yard/Mill` on `southern-yellow-pine`), and marked all 7 yard rows/cards on `cypress` as `Availability & Price Unverified — Call Yard` while keeping the `$5.50 / BF` statewide reference benchmark clearly labeled.
   - Retained buyer reminders across all 10 pages to call ahead for live stock, grade, and moisture/milling state (rough-sawn vs. surfaced/kiln-dried) before hauling.

### What Stayed Untouched (Do-Not-Touch Boundaries)
- **Out-of-scope suppliers:** South Georgia Sawmill and Lumberjacks Atlanta (not added).
- **Verified pricing preserved intact:** All verified hardwood `$ / BF` rates and plywood sheet prices on **The Wood Yard** and **Peach State Lumber Products Inc.** (including `"See Price Sheet"` on Cherry), plus big-box regional framing/OSB benchmarks on `georgia/index.html` and `georgia/southern-yellow-pine/index.html`.
- **Untouched files & systems:** Root `index.html`, `sitemap.xml`, `robots.txt`, `scripts/update-prices.mjs`, `scripts/render-homepage-snapshot.mjs`, `.github/workflows/update-prices.yml`, production Supabase databases, GA4 tracking / calculators / modals, and `C:\Users\brian_berkefeld\boardfootindex-cbkr` (strictly isolated).

---

## 2026-12-13 — Update `robots.txt` With CEO-Approved Search & AI Crawler Rules

### Scope
- **In-Scope:** [robots.txt](../robots.txt) and [docs/code-history.md](./code-history.md).
- **Standing Rules Applied:** [ANTIGRAVITY.md](../ANTIGRAVITY.md) (explicit CEO approval obtained prior to editing, static SEO & `sitemap.xml` parity, strict In-Scope vs. Do-Not-Touch boundaries, stop before committing/pushing until CEO review).

### What Changed & Why
- **Why:** Differentiate public search-discovery crawlers from AI model training crawlers under Owner / CEO policy.
- **Change:** Updated `robots.txt` (RFC 9309 format) to:
  - Explicitly allow `Googlebot`, `Bingbot`, and `OAI-SearchBot` (`Allow: /`), plus default `User-agent: *` (`Allow: /`).
  - Explicitly disallow major AI training crawlers (`GPTBot`, `CCBot`, `Google-Extended`, `ClaudeBot`, `Applebot-Extended`, `Bytespider`) with `Disallow: /`.
  - Preserve `Sitemap: https://boardfootindex.com/sitemap.xml`.

### What Stayed Untouched (Do-Not-Touch Boundaries)
- `sitemap.xml`, `georgia/`, `scripts/update-prices.mjs`, `.github/workflows/update-prices.yml`, Supabase tables/data, and `C:\Users\brian_berkefeld\boardfootindex-cbkr`.
- Prior uncommitted homepage snapshot changes (`index.html` and `scripts/render-homepage-snapshot.mjs`) left intact for joint or separate CEO commit review.

---

## 2026-12-13 — Add Pre-Rendered Static HTML Price Snapshot to Homepage (`index.html` & `scripts/render-homepage-snapshot.mjs`)

### Scope
- **In-Scope:**
  - Created dedicated static snapshot generator [scripts/render-homepage-snapshot.mjs](../scripts/render-homepage-snapshot.mjs) (Node.js ESM, zero extra dependencies; reads `public.lumber_prices` read-only and updates only `<!-- SNAPSHOT_ROWS_START --> ... <!-- SNAPSHOT_ROWS_END -->` inside `#prices-tbody`).
  - Updated [index.html](../index.html): added snapshot markers and `35` pre-rendered `public.lumber_prices` `<tr>` rows inside `<tbody id="prices-tbody" data-snapshot="true">`, plus a minimal non-clobbering guard on initial load / Supabase fallback so pre-rendered rows display immediately without JS and are seamlessly refreshed by live `loadPricesFromSupabase()` when JS runs.
  - Updated [docs/code-history.md](./code-history.md).
- **Standing Rules Applied:** [ANTIGRAVITY.md](../ANTIGRAVITY.md) (static HTML crawlability without JavaScript execution, accurate `$/BF` / `Per Sheet` / `Quote / Pending` unit separation, anon/publishable read-only access only, `scripts/update-prices.mjs` and weekly schedule untouched, strict In-Scope vs. Do-Not-Touch boundaries, local HTML validation + `/browser` QA at `1440x900` and `390x844`).

### What Changed & Why
1. **Added dedicated snapshot script (`scripts/render-homepage-snapshot.mjs`):**
   - **Why:** Read-only live crawl diagnostics showed `<tbody id="prices-tbody"></tbody>` on `https://boardfootindex.com/` was empty (`0` rows) in raw HTML without JavaScript execution, and `scripts/update_prices.py` did not exist (the repo uses Node.js ESM `scripts/update-prices.mjs`). Adding a dedicated script keeps `scripts/update-prices.mjs` and its ScraperAPI guardrails completely untouched.
   - **Change:** Implemented `scripts/render-homepage-snapshot.mjs` mirroring `index.html`'s exact `getItemPrice`, `isSheetGood`, `parseDimensionsToBf`, `isDirectPerBf`, `getItemBf`, sorting, unit-label, and OOS/backup-link rendering logic, supporting live read-only Supabase REST fetch or deterministic `--input <json>` and `--check` dry-run mode.
2. **Pre-rendered 35 `public.lumber_prices` rows inside `index.html` `#prices-tbody`:**
   - **Why:** Ensures search crawlers and non-JS clients receive all `35` regional lumber and sheet-good benchmark rows directly in raw HTML, matching the crawlability of `/georgia/`.
   - **Change:** Wrapped `<tbody id="prices-tbody" data-snapshot="true">` with `<!-- SNAPSHOT_ROWS_START -->` / `<!-- SNAPSHOT_ROWS_END -->` containing all `35` verified rows, and guarded the synchronous startup `renderPricesTable()` call (and Supabase error fallback) with `!document.querySelector('#prices-tbody tr')` so live `loadPricesFromSupabase()` still refreshes the table on success without flashing down to the 6 hardcoded `FALLBACK_ITEMS` before fetch completes.

### What Stayed Untouched (Do-Not-Touch Boundaries)
- `<head>`, JSON-LD (`Organization` & `WebSite`), `<link rel="canonical">`, CSS layout/styles, `#sync-status-pill`, interactive US map and region pills, `send-cutlist` and `price_alerts` modals/handlers, GA4 `gtag.js`, and footer disclosures in `index.html`.
- `scripts/update-prices.mjs`, `.github/workflows/update-prices.yml`, `georgia/`, `sitemap.xml`, `robots.txt`, and all Supabase database rows (read-only query only; no live scrape run).
- `C:\Users\brian_berkefeld\boardfootindex-cbkr` (strictly isolated).

---

## 2026-12-12 — Add Georgia `Dataset` JSON-LD, `apple-touch-icon` Parity & Status/Label Fixes (Issue #5)

### Scope
- **In-Scope:**
  - [georgia/index.html](../georgia/index.html)
  - All 9 Georgia species pages: [georgia/white-oak/index.html](../georgia/white-oak/index.html), [georgia/black-walnut/index.html](../georgia/black-walnut/index.html), [georgia/yellow-poplar/index.html](../georgia/yellow-poplar/index.html), [georgia/red-oak/index.html](../georgia/red-oak/index.html), [georgia/hard-maple/index.html](../georgia/hard-maple/index.html), [georgia/cherry/index.html](../georgia/cherry/index.html), [georgia/southern-yellow-pine/index.html](../georgia/southern-yellow-pine/index.html), [georgia/hickory/index.html](../georgia/hickory/index.html), and [georgia/cypress/index.html](../georgia/cypress/index.html).
  - [docs/code-history.md](./code-history.md).
- **Standing Rules Applied:** [ANTIGRAVITY.md](../ANTIGRAVITY.md) (static HTML SEO & JSON-LD parity, honest separation of verified mill quotes vs. reference benchmarks and pending mill sheets, accurate `$/BF` / per-stud / per-board / per-sheet unit separation, strict In-Scope vs. Do-Not-Touch boundaries, `/browser` verification at `1440x900` and `390x844`).

### What Changed & Why
1. **Added `Dataset` JSON-LD across all 9 Georgia species pages & `dateModified` on `/georgia/`:**
   - **Why:** Only `georgia/index.html` published a Schema.org `Dataset` node (even `yellow-poplar` had a comment referencing Dataset without the object).
   - **Change:** Added a `@type: "Dataset"` node (`#dataset`) to all 9 `georgia/<species>/index.html` JSON-LD graphs, linked `WebPage.about` → `#dataset` and `Dataset.isPartOf` → `https://boardfootindex.com/georgia/#dataset`, set `isAccessibleForFree: true`, `spatialCoverage`, `temporalCoverage: "2026-01-01/.."`, `dateModified: "2026-12-04"`, and accurate `variableMeasured` / descriptions (explicitly noting statewide reference-benchmark/pending mill sheet status on `cypress` and pending mill `$/BF` sheets alongside per-stud/per-board framing benchmarks on `southern-yellow-pine`). Added `"dateModified": "2026-12-04"` to `georgia/index.html`'s existing `Dataset` node.
2. **Added `<link rel="apple-touch-icon" href="/apple-touch-icon.png" />` to the 8 missing Georgia pages:**
   - **Why:** Only `hickory` and `cypress` (and root `index.html`) linked `/apple-touch-icon.png`.
   - **Change:** Added `<link rel="apple-touch-icon" href="/apple-touch-icon.png" />` to `georgia/index.html`, `white-oak`, `black-walnut`, `yellow-poplar`, `red-oak`, `hard-maple`, `cherry`, and `southern-yellow-pine`.
3. **Fixed status, unit-label, and naming discrepancies:**
   - **`georgia/index.html`:** Updated Cypress statewide benchmark row from `1` + `.price-live` (`$5.50 / BF`) to `0 (Ref.)` + `.price-benchmark` (`$5.50 / BF · Ref.`) to match all 7 pending mill cards and `georgia/cypress/index.html`; corrected construction-lumber unit wording (`Per-stud framing lumber & per-sheet OSB...` and `per-stud, per-board, and per-sheet construction lumber`); stamped full date `6/3/2026` on Peach State Plywood Card badge and footer note; aligned Plywood Card 2 heading to `Peach State Lumber Products Inc. — Kennesaw, GA`, section heading to `Regional Construction Lumber (Lowe's & The Home Depot)`, and Covington address to `13171 Highway 142 NW, Covington, GA 30014`.
   - **`georgia/southern-yellow-pine/index.html`:** Changed the two `Price Sheet Pending` mill card badges (`Jasper County Lumber Company` and `Champion Lumber`) from `badge-verified` to `badge-region` for parity with all other species pages.
   - **`georgia/cherry/index.html`:** Clarified `<meta name="description">` to `"from verified Georgia sawmills and hardwood yards led by The Wood Yard"` while preserving `"See Price Sheet"` on Peach State Lumber Products Inc.

### What Stayed Untouched (Do-Not-Touch Boundaries)
- Root `index.html`, `sitemap.xml`, `scripts/update-prices.mjs`, `.github/workflows/update-prices.yml`, and all Supabase tables, data, and edge functions.
- All existing mill prices, calculators, modal/alert JavaScript, GA4 `gtag.js` / `trackMillClick` tracking, and footer disclosures across `georgia/index.html` and the 9 species pages.
- `"See Price Sheet"` status on Peach State Lumber Products Inc.'s Cherry row (preserved as approved).

---

## 2026-12-12 — Fix 4 Remaining SKU & Retailer URL Mismatches in `public.lumber_prices` (Issue #4)

### Scope
- **In-Scope:** Exactly 4 approved rows in Supabase `public.lumber_prices` (updated atomically via authenticated `supabase_mcp` `execute_sql`, `updated_at = 2026-12-13 02:15:52.849363+00`) and [docs/code-history.md](./code-history.md).
- **Standing Rules Applied:** [ANTIGRAVITY.md](../ANTIGRAVITY.md) (read-only audit first, explicit confirmation before DB `UPDATE`, strict 4-row scope, verified SKUs only, no live scrape / ScraperAPI credits paused until Dec 19).

### What Changed & Why
- Replaced the 4 remaining SKU/retailer mismatches in `public.lumber_prices` using verified Home Depot SKUs (preserving the existing valid Lowe's Birch plywood URLs as `backup_url` on rows 1 & 2):
  1. **`40a021ca-82f9-45b2-80d6-47e3253c6193` — `Birch Cabinet Back / Drawer Panel` (`1/4 x 4x8`, `US`):**
     - Set `source_name = 'The Home Depot'`, `source_url = 'https://www.homedepot.com/p/Columbia-Forest-Products-1-4-in-x-4-ft-x-8-ft-PureBond-Birch-Plywood-165891/100092485'`, and moved the existing Lowe's `1/4 x 4x8` Birch SKU to `backup_url = 'https://www.lowes.com/pd/Top-Choice-1-4-in-HPVA-Birch-Plywood-Application-as-4-x-8/1000177993'`.
  2. **`6d698817-c53c-4b89-bb46-d30aa42f1c6f` — `Birch Cabinet Grade Plywood (PureBond)` (`3/4 x 4x8`, `US`):**
     - Set `source_name = 'The Home Depot'`, `source_url = 'https://www.homedepot.com/p/Columbia-Forest-Products-3-4-in-x-4-ft-x-8-ft-PureBond-Birch-Plywood-165921/100077837'`, and moved the existing Lowe's `3/4 x 4x8` Birch SKU to `backup_url = 'https://www.lowes.com/pd/Top-Choice-SkyPly-3-4-in-HPVA-Birch-Plywood-Application-as-4-x-8/1000083327'`.
  3. **`f2cd8923-35bb-4cc8-86d8-35708e6aa0da` — `CDX Structural Plywood` (`23/32 (3/4) x 4x8`, `US`):**
     - Replaced mismatched Lowe's `15/32` Pressure-Treated SKU with `source_name = 'The Home Depot'` and `source_url = 'https://www.homedepot.com/p/23-32-in-x-4-ft-x-8-ft-RTD-Sheathing-Syp-Plywood-157946/100041308'`. Left `backup_url` untouched (`null`).
  4. **`29ee26b2-1209-46a8-8220-b579d35b2bab` — `Southern Yellow Pine #2 Prime` (`2x8x12`, `US`):**
     - Replaced mismatched Lowe's `2x10x12` SKU with `source_name = 'The Home Depot'` and `source_url = 'https://www.homedepot.com/p/2-in-x-8-in-x-12-ft-2-Premium-Grade-Southern-Yellow-Pine-Dimensional-Lumber-70013410/315988667'`. Left `backup_url` untouched (`null`).

### What Stayed Untouched (Do-Not-Touch Boundaries)
- All other `31` rows in `public.lumber_prices`, plus `unit_price`, `price_per_board_foot`, `stock_status`, and all non-URL/source columns on the 4 updated rows.
- `backup_url` on rows `f2cd8923-35bb-4cc8-86d8-35708e6aa0da` and `29ee26b2-1209-46a8-8220-b579d35b2bab` (left `null`).
- `index.html`, `georgia/`, `sitemap.xml`, `scripts/update-prices.mjs`, `.github/workflows/update-prices.yml`, and all other repo files.
- No live scrape was run and `update-prices.yml` was not triggered.

---

## 2026-12-12 — Add Georgia Hickory & Cypress Species Pages, Fix SYP Syntax Error & Sync Cross-Links (Issue #3)

### Scope
- **In-Scope:**
  - Created [georgia/hickory/index.html](../georgia/hickory/index.html) and [georgia/cypress/index.html](../georgia/cypress/index.html).
  - Fixed [georgia/southern-yellow-pine/index.html](../georgia/southern-yellow-pine/index.html) (`escapeHtml()` quote syntax error and unescaped `&` entities).
  - Synced `.species-links-bar` (all 8 sibling species) and `#alert-species` (all 9 species including `Southern Yellow Pine`) across [georgia/yellow-poplar/index.html](../georgia/yellow-poplar/index.html), [georgia/red-oak/index.html](../georgia/red-oak/index.html), [georgia/hard-maple/index.html](../georgia/hard-maple/index.html), [georgia/cherry/index.html](../georgia/cherry/index.html), [georgia/white-oak/index.html](../georgia/white-oak/index.html), and [georgia/black-walnut/index.html](../georgia/black-walnut/index.html).
  - Updated [docs/code-history.md](./code-history.md).
- **Standing Rules Applied:** [ANTIGRAVITY.md](../ANTIGRAVITY.md) (Georgia-first static HTML crawlability, sitemap parity resolving 2 live 404s, honest separation of verified mill quotes vs. reference benchmarks and pending mill sheets, buyer caveats on stock/grade/milling state, GA4 click tracking, `/browser` verification at `1440x900` and `390x844`).

### What Changed & Why
1. **Created `/georgia/hickory/index.html`:**
   - **Why:** Listed in `sitemap.xml` and linked from `/georgia/` and sibling species pages, causing a live 404.
   - **Change:** Built full static HTML page matching the Georgia species template (canonical, OG, `Organization`/`WebPage`/`BreadcrumbList` JSON-LD, `apple-touch-icon`, GA4 `gtag.js` + `trackMillClick()`, `@media (max-width: 640px)` modal/estimator responsive rules, all 8 sibling `.species-links-bar` pills, all 9 `#alert-species` options). Populated verified Hickory rates from `/georgia/` (`$4.70/BF` 4/4 GA avg; Peach State Lumber `$3.40` 4/4 & `$6.40` 8/4 FAS KD; The Wood Yard `$6.00` 4/4 & `$9.75` 8/4 retail; 5 remaining verified GA yards as `Price Sheet Pending`), with explicit per-sheet plywood separation and buyer caveats.
2. **Created `/georgia/cypress/index.html`:**
   - **Why:** Listed in `sitemap.xml` and linked from `/georgia/` and sibling species pages, causing a live 404.
   - **Change:** Built full static HTML page with the same template and explicitly distinguished the `$5.50/BF` 4/4 Georgia statewide reference benchmark from the 7 individual Georgia yards (all honestly marked `Price Sheet Pending`—no fabricated mill quotes), with custom-quote calculator presets and buyer caveats.
3. **Fixed `/georgia/southern-yellow-pine/index.html`:**
   - **Why:** `escapeHtml()` had `.replace(/"/g, """)` (a JavaScript `SyntaxError` breaking the calculator and modals), plus unescaped `&` characters in `<title>`, `<h1>`, `<h2>`, nav links, and table cells.
   - **Change:** Restored valid HTML entity escaping in `escapeHtml()` and escaped `&` → `&amp;` across static HTML text.
4. **Synced cross-links and alert dropdowns across the 6 sibling species pages:**
   - **Why:** `yellow-poplar`, `red-oak`, `hard-maple`, and `cherry` were missing links to newer species pages in `.species-links-bar`, and all 6 omitted `Southern Yellow Pine` from `#alert-species`.
   - **Change:** Updated only `.species-links-bar` and `#alert-species` without altering any species copy, mill tables, or prices.

### What Stayed Untouched (Do-Not-Touch Boundaries)
- Root `index.html`, `georgia/index.html`, `sitemap.xml`, `scripts/update-prices.mjs`, `.github/workflows/update-prices.yml`, and all Supabase tables/data.
- Species copy, buying guides, mill pricing, and calculators on `yellow-poplar`, `red-oak`, `hard-maple`, `cherry`, `white-oak`, and `black-walnut`.

---

## 2026-12-12 — Fix 3 Mismatched Product URLs in `public.lumber_prices` (Issue #2)

### Scope
- **In-Scope:** Exactly 3 approved rows in Supabase `public.lumber_prices` (updated via authenticated `supabase_mcp` `execute_sql` transaction, `updated_at = 2026-12-13 01:43:14.566824+00`) and [docs/code-history.md](./code-history.md).
- **Standing Rules Applied:** [ANTIGRAVITY.md](../ANTIGRAVITY.md) (read-only audit first, explicit confirmation before DB `UPDATE`, strict 3-row scope, no live scrape / ScraperAPI credits preserved).

### What Changed & Why
- Read-only audit confirmed `0` remaining `/b/` category URLs in `public.lumber_prices`, but uncovered 3 wrong-SKU or inverted-retailer URLs among the 6 audited materials. Applied only the 3 approved updates:
  1. **`0125be85-d32d-418e-b2f7-720b3dc78652` — `Poplar S4S Face Frame / Trim Board` (`1x6x8 (3/4 actual)`, `US`):**
     - Replaced mismatched `1x3x12` finger-jointed primed poplar SKU with `source_url = 'https://www.homedepot.com/p/1-in-x-6-in-x-8-ft-Poplar-Board-0018366/202089184'`. Left `backup_url` untouched (`null`).
  2. **`e001db9b-95b0-4dcf-ac12-551f77d49b7a` — `Tongue & Groove OSB Subfloor` (`23/32 (3/4) x 4x8`, `US`):**
     - Replaced mismatched Lowe's `1-1/8"` Douglas Fir plywood SKU with `source_url = 'https://www.homedepot.com/p/23-32-in-T-G-OSB-Subfloor-920924/100054132'`. Left `backup_url` untouched (`null`).
  3. **`dfb170bd-8e2f-49ee-b2da-37b49f423bd8` — `Southern Yellow Pine #2 Stud` (`2x4x8`, `US`):**
     - Swapped inverted Home Depot / Lowe's URLs so `source_url` matches `source_name = 'The Home Depot'`:
       - `source_url = 'https://www.homedepot.com/p/2-in-x-4-in-x-8-ft-2-Kiln-Dried-Southern-Yellow-Pine-Dimensional-Lumber-208-642921/323099120'`
       - `backup_url = 'https://www.lowes.com/pd/2-in-x-4-in-x-8-ft-Southern-Yellow-Pine-Stud-Common-1-5-in-x-3-5-in-Actual/1000028839'`

### What Stayed Untouched (Do-Not-Touch Boundaries)
- All other 32 rows in `public.lumber_prices`, including the 4 out-of-scope SKU/retailer mismatches noted during audit (`Birch Cabinet Back / Drawer Panel`, `Birch Cabinet Grade Plywood (PureBond)`, `CDX Structural Plywood`, and `Southern Yellow Pine #2 Prime` `2x8x12`).
- `backup_url` on rows `0125be85-d32d-418e-b2f7-720b3dc78652` and `e001db9b-95b0-4dcf-ac12-551f77d49b7a` (left `null` until canonical Lowe's `/pd/` URLs are verified).
- `unit_price`, `price_per_board_foot`, `stock_status`, and all other columns on the 3 updated rows (only `source_url`, `backup_url` on row 3, and `updated_at` were changed).
- `.github/workflows/update-prices.yml`, `scripts/update-prices.mjs`, `index.html`, `georgia/index.html`, and all other repo files.
- No live scrape was run and `update-prices.yml` was not triggered (ScraperAPI credits stay paused until Dec 19).

---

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

## 2026-12-26 — Wood Products Phase 1 (draft review; not production)
- Adds the Wood Products hub, Plywood & Sheet Goods and Dimensional Lumber using the approved Calculator Center styling and isolated solid-background product introduction. Adds a consistent Wood Products navigation item and three sitemap URLs.
- Moves four existing plywood cards and Southern Oaks 1x/2x prices; moves retail dimensional rows. Keeps existing Southern Oaks beams, held/NA values, January 2026 pricing date, all eight local supplier profiles and other offerings in the directory. Old shared section/price anchors redirect to the new routes. Existing store-specific live read is split by product category; static snapshots stay in place on failed/incomplete reads.
- `data/georgia-product-records.json` is the maintained source for the affected public supplier records, original price card markup and estimator references. Update it, then run `node scripts/render-wood-products.mjs`; `--check` and `node --test tests/wood-products.test.mjs` verify synchronized generated views. The shared generated estimator catalog preserves legacy values and supplies both estimator copies. Unrelated legacy species pages/benchmark pricing and the existing Supabase-backed homepage stay outside this migration.
- No database schema or data mutation, price updater/workflow, calculator math, API or print-access changes. Retail hydration uses the established read-only table; production email and GA4 calls were not exercised in local tests.
- Approval gate: review draft branch/preview, independent Gemini assessment, desktop and mobile visual checks and CEO merge authorization. Do not merge or deploy to production before those checks.

### 2026-12-26 — Phase 1 independent-review corrections (draft PR #11)
- Correct all six product-page price-alert and supplier-submission payloads to use `window.location.pathname`, preserving actual page attribution without changing tables, fields, consent, or submission logic. Removed the obsolete takeoff-only print hiding rule from the three product pages; existing calculator print behavior is untouched.
- Georgia's two legacy anchor IDs are unique and intentionally kept as direct-link fallbacks when JavaScript is disabled; the existing redirects handle previously shared hashes. Added explicit regression tests.
- Fast-follow SSOT hardening: replace all 49 positional `priceRef` pointers with stable item identifiers and structured price records, with a migration/reordering regression test. Until that change is approved and verified, preserve canonical table row/order and price-slot positions; run the generator and reconciliation after every permitted edit. No broader migration or changes to database, scraper, calculator math or production main branch in this review pass.

### 2026-12-26 — Urgent Southern Oaks supplier-profile restoration
- Restore the original Section A (1x Dimensional Lumber) and Section B (2x Dimensional Lumber) before Section C (Beams & Timbers) within Southern Oaks Lumber on Find Suppliers (/georgia/). View 1x, 2x and S2S Pricing links open the local tables again. Previously shared Southern Oaks hash links now resolve locally, including the S2S highlighting.
- Both the supplier directory and the dedicated Dimensional Lumber page render the same original pricing tables from the existing canonical Georgia product records; no independent prices, row reordering or JSON data edits. Preserve all 23 URLs, all supplier data, the estimator catalog, dedicated Wood Products routes, database, scraper/workflow, calculator math and APIs unchanged.
- Review gate: exact-viewport local QA and a scoped pull request before production publication.

## 2026-12-26 — Product-centric Wood Products comparison (preview)
- CEO-directed reorganization of the existing plywood and dimensional lumber category pages around product type/nominal size. Product groups show supplier, exact listed specifications, price per sheet/piece, dates and location/contact/source links; comparison never implies that differing grades, cores, treatments or actual dimensions are equivalent. Search and company/store filters progressively enhance the crawlable static cards.
- `scripts/comparison-source.mjs` derives semantic product/offer identifiers and display prices from the existing canonical supplier records; `products/comparison-model.mjs` shares retail classification and product grouping with live read-only hydration. No additional maintained price list, database schema change or positional estimator ref migration. Ambiguous source-option groupings remain exactly as supplied rather than guessing price-to-option alignment.
- Reconcile all 24 specialty plywood rows, five historical retail sheet rows represented as eight explicit store offers, all 40 Southern Oaks lengths/145 price slots, eight retail dimensional offers and Jasper's quote-only offering. Retail snapshots are retained on failed/partial reads; complete reads replace only retail rows. Prior Southern Oaks dimensional table deep links resolve to restored exact tables in the directory; other legacy supplier links filter product views, with no-JS static anchors.
- Scope: two product pages, product CSS, generator/model, retail view, tests and this log only. Find Suppliers, all other pages, navigation, sitemap/canonicals, existing JSON, estimator, weekly price updater/workflow, Supabase, APIs and lead payloads stay unchanged. SEO optimization follows separately after CEO approval and production verification.

### Wood Products — product-first visual refinement (CEO review)
- Distinct branded product headers and nominal-size sections; exact matching listed specifications appear once above their supplier offers, without asserting that different grades, treatments or panel cores are interchangeable.
- Compact two-line supplier presentation (short supplier name; city/contact action). Original supplier names, dates, addresses, exact source specifications and options remain in the per-offer source disclosure. Existing pricing, links, filters, fallback, and canonical SSOT are unchanged.

## 2026-12-26 — SEO Phase 2: 23-page metadata and buyer paths (draft)
- Introduce an editorial-only `data/seo-pages.json` manifest and deterministic `scripts/render-seo-pages.mjs --check` renderer. Improve titles and descriptions for existing buyer-intent routes, align Open Graph and page schema, retain established Georgia/species titles, and avoid embedding volatile benchmark prices in snippets.
- Add structured breadcrumbs matching the existing on-page breadcrumbs for the five standalone calculators that lacked them. Preserve the homepage WebSite identity and all existing Organization, Dataset, ItemList and BreadcrumbList entities. Add crawlable, contextual related-product, calculator and supplier links on all 23 existing routes.
- No price changes, supplier data changes, route or sitemap changes, new analytics, database/API changes, workflow changes, calculator or estimator logic changes. Generated Wood Products sections and single-source price records remain unchanged. Future SEO changes should update the manifest and rerun both generator checks and tests.
- Preview and visual QA required before independent CEO publication authorization.

## Phase 1 sheet cutlist optimizer
Added the approved client-side sheet planner, Calculator Center entry and sitemap URL. The release includes stock and kerf presets, fixed and automatic sheet counts, and printable cut layouts keyed by matching dimensions.


## 2026-12-29 — Hamsley Hardwood
Added Hawkinsville directory card, ItemList entry 25 and five species links via Georgia records. Source https://hamsleyhardwood.com/visit-us and March 2026 supplier sheet. No numeric price republication, benchmark, database, priceRef, calculator or updater changes.

## 2026-12-29 — Hamsley published sheet
Display March 2026 supplier PDF rates in the directory and five matching species tables from one record. Keep generic maple and poplar unclassified. No benchmark, updater, estimator, or database changes.

## 2026-12-29 — Social link previews
Set a shared 1200 × 630 PNG and Open Graph / Twitter Card metadata for all 24 sitemap pages. Original logo centered inside the square crop. Existing page titles, canonical URLs, layouts, pricing, tracking and calculator logic unchanged.
