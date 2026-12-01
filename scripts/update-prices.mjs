<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Board Foot Index | Lumber Calculator & Regional Sawmill Price Directory</title>
  <meta name="description" content="Calculate board feet and project lumber costs instantly. Explore verified state sawmill directories and regional lumber price benchmarks starting with Georgia." />
  <link rel="canonical" href="https://boardfootindex.com/" />

  <meta property="og:type" content="website" />
  <meta property="og:url" content="https://boardfootindex.com/" />
  <meta property="og:title" content="Board Foot Index | Lumber Calculator & State Price Directories" />
  <meta property="og:description" content="Calculate board-foot totals and explore live regional sawmill and lumber yard directories." />

  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Playfair+Display:wght@600;700&display=swap" rel="stylesheet" />

  <style>
    :root {
      --bg-page: #F7F4EE;
      --bg-surface: #FCFBF8;
      --bg-subtle: #EFECE4;
      --ink-primary: #1B2420;
      --ink-secondary: #4D5953;
      --ink-muted: #707C76;
      --forest-dark: #15211C;
      --forest-mid: #1F322A;
      --pine-accent: #245740;
      --pine-hover: #1B4331;
      --brass-accent: #B47B2B;
      --brass-hover: #9A6620;
      --brass-bg: #FBF4E6;
      --brass-border: #E5CD9F;
      --border-light: #DFD8CA;
      --border-strong: #C6BCAE;
      --radius-sm: 6px;
      --radius-md: 10px;
      --radius-lg: 14px;
      --shadow-sm: 0 1px 3px rgba(21, 33, 28, 0.06);
      --shadow-md: 0 6px 20px rgba(21, 33, 28, 0.08);
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
      background-color: var(--bg-page);
      color: var(--ink-primary);
      line-height: 1.55;
      -webkit-font-smoothing: antialiased;
    }

    .container {
      max-width: 1140px;
      margin: 0 auto;
      padding: 0 20px;
    }

    /* Header */
    .site-header {
      background-color: var(--forest-dark);
      color: #F7F4EE;
      border-bottom: 1px solid rgba(255, 255, 255, 0.1);
      padding: 16px 0;
    }

    .header-inner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      text-decoration: none;
      color: #F7F4EE;
    }

    .brand-mark {
      width: 34px;
      height: 34px;
      border-radius: var(--radius-sm);
      background: linear-gradient(135deg, var(--brass-accent), #8F5E1B);
      display: grid;
      place-items: center;
      font-family: 'JetBrains Mono', monospace;
      font-weight: 700;
      font-size: 14px;
      color: #FFF;
      letter-spacing: -0.5px;
    }

    .brand-name {
      font-family: 'Playfair Display', Georgia, serif;
      font-size: 20px;
      font-weight: 700;
    }

    .nav-links {
      display: flex;
      align-items: center;
      gap: 20px;
      font-size: 14px;
    }

    .nav-links a {
      color: #D5DDD9;
      text-decoration: none;
      font-weight: 500;
    }

    .nav-links a:hover {
      color: #FFFFFF;
    }

    .state-nav-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background-color: var(--brass-accent);
      color: #FFFFFF !important;
      padding: 7px 14px;
      border-radius: 999px;
      font-size: 13px;
      font-weight: 600;
      text-decoration: none;
      transition: background-color 0.15s ease;
    }

    .state-nav-pill:hover {
      background-color: var(--brass-hover);
    }

    /* Hero */
    .hero {
      background: linear-gradient(180deg, var(--forest-dark) 0%, var(--forest-mid) 100%);
      color: #F7F4EE;
      padding: 48px 0 54px;
      border-bottom: 3px solid var(--brass-accent);
    }

    .hero h1 {
      font-family: 'Playfair Display', Georgia, serif;
      font-size: clamp(30px, 4.2vw, 44px);
      line-height: 1.15;
      margin-bottom: 14px;
      color: #FFFFFF;
      max-width: 760px;
    }

    .hero p {
      color: #D5DDD9;
      font-size: 17px;
      max-width: 660px;
    }

    /* Main Content */
    main {
      padding: 36px 0 64px;
    }

    /* Prominent State Selector Card */
    .state-hub-banner {
      background: var(--bg-surface);
      border: 1px solid var(--border-strong);
      border-left: 6px solid var(--brass-accent);
      border-radius: var(--radius-lg);
      padding: 24px 28px;
      margin-bottom: 36px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 20px;
      box-shadow: var(--shadow-md);
    }

    .state-hub-badge {
      display: inline-block;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.9px;
      font-weight: 700;
      color: #8A5A16;
      background: var(--brass-bg);
      border: 1px solid var(--brass-border);
      padding: 3px 10px;
      border-radius: 999px;
      margin-bottom: 8px;
    }

    .state-hub-banner h2 {
      font-family: 'Playfair Display', Georgia, serif;
      font-size: 24px;
      color: var(--ink-primary);
      margin-bottom: 4px;
    }

    .state-hub-banner p {
      font-size: 14.5px;
      color: var(--ink-secondary);
      max-width: 620px;
    }

    .state-hub-actions {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }

    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 11px 18px;
      border-radius: var(--radius-sm);
      font-weight: 600;
      font-size: 14px;
      cursor: pointer;
      border: 1px solid transparent;
      transition: all 0.15s ease;
      text-decoration: none;
    }

    .btn-brass {
      background-color: var(--brass-accent);
      color: #FFFFFF;
    }

    .btn-brass:hover {
      background-color: var(--brass-hover);
    }

    .btn-outline {
      background-color: #FFFFFF;
      border-color: var(--border-strong);
      color: var(--ink-primary);
    }

    .btn-outline:hover {
      background-color: var(--bg-subtle);
    }

    .state-coming-soon {
      font-size: 12px;
      color: var(--ink-muted);
      background: var(--bg-subtle);
      padding: 9px 13px;
      border: 1px dashed var(--border-strong);
      border-radius: var(--radius-sm);
    }

    /* Calculator Section */
    .section-header {
      margin-bottom: 16px;
    }

    .section-header h2 {
      font-family: 'Playfair Display', Georgia, serif;
      font-size: 26px;
      color: var(--ink-primary);
    }

    .section-header p {
      color: var(--ink-secondary);
      font-size: 14px;
    }

    .card {
      background: var(--bg-surface);
      border: 1px solid var(--border-light);
      border-radius: var(--radius-lg);
      box-shadow: var(--shadow-sm);
      padding: 24px;
    }

    .table-wrap {
      overflow-x: auto;
    }

    .calc-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 16px;
    }

    .calc-table th {
      text-align: left;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.6px;
      color: var(--ink-secondary);
      padding: 8px 10px;
      border-bottom: 1px solid var(--border-light);
    }

    .calc-table td {
      padding: 8px 6px;
      border-bottom: 1px solid var(--bg-subtle);
      vertical-align: middle;
    }

    .calc-input, .calc-select {
      width: 100%;
      padding: 8px 10px;
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-sm);
      background: #FFFFFF;
      font-family: inherit;
      font-size: 14px;
      color: var(--ink-primary);
    }

    .calc-input.num {
      font-family: 'JetBrains Mono', monospace;
    }

    .btn-remove {
      background: transparent;
      border: 1px solid var(--border-light);
      color: var(--ink-muted);
      padding: 6px 10px;
      border-radius: var(--radius-sm);
      cursor: pointer;
      font-size: 13px;
    }

    .btn-remove:hover {
      color: #A63A2B;
      border-color: #D8A7A0;
    }

    .calc-controls {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 16px;
      padding-top: 8px;
    }

    .calc-summary {
      display: flex;
      gap: 24px;
      align-items: center;
      background: var(--bg-subtle);
      padding: 12px 18px;
      border-radius: var(--radius-md);
      border: 1px solid var(--border-light);
    }

    .calc-stat-label {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.6px;
      color: var(--ink-secondary);
    }

    .calc-stat-val {
      font-family: 'JetBrains Mono', monospace;
      font-size: 20px;
      font-weight: 700;
      color: var(--pine-accent);
    }

    footer {
      background: var(--forest-dark);
      color: #B6C2BC;
      padding: 28px 0;
      font-size: 13px;
      border-top: 3px solid var(--brass-accent);
    }

    .footer-inner {
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
    }
  </style>
</head>
<body>

  <header class="site-header">
    <div class="container header-inner">
      <a href="/" class="brand">
        <span class="brand-mark">BFI</span>
        <span class="brand-name">Board Foot Index</span>
      </a>
      <nav class="nav-links">
        <a href="#calculator">Board-Foot Calculator</a>
        <a href="/georgia/" class="state-nav-pill">Georgia Lumber Index →</a>
      </nav>
    </div>
  </header>

  <section class="hero">
    <div class="container">
      <h1>Regional Sawmill Prices & Board-Foot Calculator</h1>
      <p>Calculate exact project lumber totals and browse verified local sawmills, hardwood yards, and regional construction lumber benchmarks.</p>
    </div>
  </section>

  <main class="container">

    <!-- Clean, Visible State Selection Banner -->
    <section class="state-hub-banner" aria-label="Select Your State">
      <div>
        <span class="state-hub-badge">Active State Directory</span>
        <h2>Select Your State: Georgia</h2>
        <p>View verified Georgia sawmills, rough-sawn hardwood yards, and regional Lowe's & Home Depot framing and panel benchmarks.</p>
      </div>
      <div class="state-hub-actions">
        <a href="/georgia/" class="btn btn-brass">Browse Georgia Sawmills & Prices →</a>
        <span class="state-coming-soon">Additional states coming soon</span>
      </div>
    </section>

    <!-- Evergreen Board-Foot Calculator -->
    <section id="calculator">
      <div class="section-header">
        <h2>Board-Foot Project Calculator</h2>
        <p>Formula: (Thickness in inches × Width in inches × Length in feet) ÷ 12 × Quantity</p>
      </div>

      <div class="card">
        <div class="table-wrap">
          <table class="calc-table">
            <thead>
              <tr>
                <th style="width: 24%;">Species / Label</th>
                <th style="width: 14%;">Thickness</th>
                <th style="width: 12%;">Width (in)</th>
                <th style="width: 12%;">Length (ft)</th>
                <th style="width: 10%;">Qty</th>
                <th style="width: 14%;">Rate ($/BF)</th>
                <th style="width: 10%;">Board Ft</th>
                <th style="width: 4%;"></th>
              </tr>
            </thead>
            <tbody id="calc-rows"></tbody>
          </table>
        </div>

        <div class="calc-controls">
          <div style="display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
            <button type="button" class="btn btn-outline" id="add-row-btn">+ Add Row</button>
            <label style="font-size: 13px; color: var(--ink-secondary); display: flex; align-items: center; gap: 6px;">
              Waste / Kerf:
              <select id="waste-select" class="calc-select" style="width: auto; padding: 6px 10px;">
                <option value="0">0% (Exact Net)</option>
                <option value="0.10" selected>+10% Standard</option>
                <option value="0.15">+15% Rough Lumber</option>
                <option value="0.20">+20% Character / Knotty</option>
              </select>
            </label>
          </div>

          <div class="calc-summary">
            <div>
              <div class="calc-stat-label">Total Board Feet</div>
              <div class="calc-stat-val" id="total-bf">0.00 BF</div>
            </div>
            <div>
              <div class="calc-stat-label">Estimated Cost</div>
              <div class="calc-stat-val" id="total-cost">$0.00</div>
            </div>
          </div>
        </div>
      </div>
    </section>

  </main>

  <footer>
    <div class="container footer-inner">
      <div><strong style="color: #F7F4EE;">BoardFootIndex.com</strong> — Regional Lumber Pricing & Sawmill Directory</div>
      <div><a href="/georgia/" style="color: #D9C398; text-decoration: none;">Georgia Lumber Index</a></div>
    </div>
  </footer>

  <script>
    const SPECIES_LIST = [
      "White Oak",
      "Red Oak",
      "Yellow Poplar",
      "Black Walnut",
      "Southern Yellow Pine",
      "Hard Maple",
      "Cherry",
      "Hickory"
    ];

    function addCalcRow(defaults = {}) {
      const tbody = document.getElementById("calc-rows");
      const tr = document.createElement("tr");
      const options = SPECIES_LIST.map(sp =>
        `<option value="${sp}" ${defaults.species === sp ? "selected" : ""}>${sp}</option>`
      ).join("");

      tr.innerHTML = `
        <td><select class="calc-select">${options}</select></td>
        <td>
          <select class="calc-select row-thickness" onchange="recalculateTotals()">
            <option value="1" ${defaults.thickness === 1 ? "selected" : ""}>4/4 (1")</option>
            <option value="1.25" ${defaults.thickness === 1.25 ? "selected" : ""}>5/4 (1.25")</option>
            <option value="1.5" ${defaults.thickness === 1.5 ? "selected" : ""}>6/4 (1.5")</option>
            <option value="2" ${defaults.thickness === 2 ? "selected" : ""}>8/4 (2")</option>
            <option value="3" ${defaults.thickness === 3 ? "selected" : ""}>12/4 (3")</option>
          </select>
        </td>
        <td><input type="number" class="calc-input num row-width" min="0.5" step="0.25" value="${defaults.width || 6}" oninput="recalculateTotals()" /></td>
        <td><input type="number" class="calc-input num row-length" min="1" step="0.5" value="${defaults.length || 8}" oninput="recalculateTotals()" /></td>
        <td><input type="number" class="calc-input num row-qty" min="1" step="1" value="${defaults.qty || 4}" oninput="recalculateTotals()" /></td>
        <td><input type="number" class="calc-input num row-rate" min="0" step="0.05" placeholder="0.00" oninput="recalculateTotals()" /></td>
        <td style="font-family: 'JetBrains Mono', monospace; font-weight: 600;" class="row-bf-out">0.00</td>
        <td><button type="button" class="btn-remove" onclick="removeCalcRow(this)" title="Remove row">×</button></td>
      `;

      tbody.appendChild(tr);
      recalculateTotals();
    }

    function removeCalcRow(btn) {
      const tbody = document.getElementById("calc-rows");
      if (tbody.children.length > 1) {
        btn.closest("tr").remove();
        recalculateTotals();
      }
    }

    function recalculateTotals() {
      const rows = document.querySelectorAll("#calc-rows tr");
      const wasteMultiplier = 1 + parseFloat(document.getElementById("waste-select").value || "0");
      let totalBf = 0;
      let totalCost = 0;

      rows.forEach(row => {
        const t = parseFloat(row.querySelector(".row-thickness").value) || 0;
        const w = parseFloat(row.querySelector(".row-width").value) || 0;
        const l = parseFloat(row.querySelector(".row-length").value) || 0;
        const q = parseFloat(row.querySelector(".row-qty").value) || 0;
        const rate = parseFloat(row.querySelector(".row-rate").value) || 0;

        const rowBf = ((t * w * l) / 12) * q;
        row.querySelector(".row-bf-out").textContent = rowBf.toFixed(2);

        totalBf += rowBf;
        totalCost += rowBf * rate;
      });

      document.getElementById("total-bf").textContent = `${(totalBf * wasteMultiplier).toFixed(2)} BF`;
      document.getElementById("total-cost").textContent = `$${(totalCost * wasteMultiplier).toFixed(2)}`;
    }

    function initHomePage() {
      addCalcRow({ species: "White Oak", thickness: 1, width: 6, length: 8, qty: 6 });
      addCalcRow({ species: "Yellow Poplar", thickness: 1, width: 8, length: 8, qty: 4 });
      document.getElementById("add-row-btn").addEventListener("click", () => addCalcRow());
      document.getElementById("waste-select").addEventListener("change", recalculateTotals);
    }

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initHomePage);
    } else {
      initHomePage();
    }
  </script>
</body>
</html>
