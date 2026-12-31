// BoardfootIndex 2D Sheet Cutlist Optimizer — Deterministic Guillotine Cutting Engine
// Coordinate convention:
//   x: 0..W along sheet width (horizontal / short-or-first axis, e.g., 48 in)
//   y: 0..H along sheet length (vertical / grain axis by default, e.g., 96 in)
//   Rip cut: parallel to grain axis (vertical line, constant x, runs along y)
//   Crosscut: perpendicular to grain axis (horizontal line, constant y, runs along x)

export const TICKS_PER_INCH = 128;
export const SQ_TICKS_PER_SQ_INCH = TICKS_PER_INCH * TICKS_PER_INCH; // 16384
export const MAX_INCHES = 10000;
export const MAX_TICKS = MAX_INCHES * TICKS_PER_INCH;
export const MAX_PIECES = 500;

// Documented reusable offcut threshold:
// A remnant is classified as reusable if both dimensions are at least 6 in
// AND its area is at least 72 sq in (e.g., 6x12 in or 8x9 in).
export const REUSABLE_OFFCUT_MIN_SIDE_TICKS = 6 * TICKS_PER_INCH; // 768 ticks (6 in)
export const REUSABLE_OFFCUT_MIN_AREA_SQ_TICKS = 72 * SQ_TICKS_PER_SQ_INCH; // 72 sq in

export const MAX_CANDIDATES = 56;
export const MAX_OPERATIONS = 250000;

export const MODES = {
  best_yield: {
    id: 'best_yield',
    label: 'Best Material Yield',
    shortLabel: 'Best Yield',
    description:
      'Minimizes irrecoverable material loss (trim, kerf, and non-reusable scrap) first, then maximizes the largest reusable offcut (at least 6 × 6 in and 72 sq in).',
  },
  small_shop: {
    id: 'small_shop',
    label: 'Small Shop Mode',
    shortLabel: 'Small Shop',
    description:
      'Minimizes full-length rips first, then shortens the longest production cut, then reduces cut count and total saw distance. Prefers crosscut-first breakdown for easier handling of full 48 × 96 in sheets.',
  },
  fewest_cuts: {
    id: 'fewest_cuts',
    label: 'Fewest Cuts',
    shortLabel: 'Fewest Cuts',
    description:
      'Minimizes total production saw passes first, then minimizes total production cutting distance for faster batch breakdown.',
  },
};

export function parseTicks(input, label = 'measurement', { allowZero = false } = {}) {
  const s = String(input ?? '').trim();
  if (!s) throw new Error(`Enter a valid ${label}.`);
  let n = NaN;
  const frac = s.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/);
  if (frac) {
    const den = Number(frac[3]);
    if (den > 0) n = Number(frac[1] || 0) + Number(frac[2]) / den;
  } else if (/^\d+(?:\.\d+)?$|^\.\d+$/.test(s)) {
    n = Number(s);
  }
  if (!Number.isFinite(n) || n < 0 || n > MAX_INCHES) {
    throw new Error(`Enter ${label} from 0 to 10,000 inches as a decimal or fraction.`);
  }
  const exactTicks = n * TICKS_PER_INCH;
  const roundedTicks = Math.round(exactTicks);
  if (!Number.isSafeInteger(roundedTicks) || roundedTicks < 0 || roundedTicks > MAX_TICKS) {
    throw new Error(`Measurement ${label} exceeds safe integer bounds.`);
  }
  if (!allowZero && roundedTicks <= 0) {
    throw new Error(`${label} must be at least 1/128 inch.`);
  }
  const rounded = Math.abs(exactTicks - roundedTicks) > 1e-9;
  return {
    ticks: roundedTicks,
    rounded,
    rawInput: s,
    originalValue: n,
    roundedInches: roundedTicks / TICKS_PER_INCH,
  };
}

export function ticks(input) {
  return parseTicks(input, 'measurement', { allowZero: true }).ticks;
}

export function formatInches(t) {
  const val = t / TICKS_PER_INCH;
  if (Number.isInteger(val)) return String(val);
  // Up to 7 decimal places for 1/128 = 0.0078125, strip trailing zeros
  return val.toFixed(7).replace(/\.?0+$/, '');
}

export function formatAreaSqIn(sqTicks) {
  const val = sqTicks / SQ_TICKS_PER_SQ_INCH;
  return val.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function formatPercent(numerator, denominator) {
  if (!denominator) return '0.0%';
  return ((100 * numerator) / denominator).toFixed(1) + '%';
}

export function isReusableRemnant(w, h) {
  return (
    w >= REUSABLE_OFFCUT_MIN_SIDE_TICKS &&
    h >= REUSABLE_OFFCUT_MIN_SIDE_TICKS &&
    w * h >= REUSABLE_OFFCUT_MIN_AREA_SQ_TICKS
  );
}

export function buildTrimCuts(W, H, trim) {
  if (trim <= 0) return [];
  const cuts = [];
  // Trim includes its kerf within the edge allowance.
  // Order: rip left edge, rip right edge, crosscut top edge, crosscut bottom edge.
  let cur = { x: 0, y: 0, w: W, h: H };

  // 1. Left edge trim (rip along full raw length H)
  const leftRem = { x: trim, y: 0, w: W - trim, h: H };
  cuts.push({
    phase: 'trim',
    step: 1,
    edge: 'left',
    axis: 'rip',
    coord: trim,
    start: 0,
    end: H,
    length: H,
    parentRect: { ...cur },
    removedRect: { x: 0, y: 0, w: trim, h: H },
    remainingRect: { ...leftRem },
  });
  cur = leftRem;

  // 2. Right edge trim (rip along full raw length H)
  const rightRem = { x: trim, y: 0, w: W - 2 * trim, h: H };
  cuts.push({
    phase: 'trim',
    step: 2,
    edge: 'right',
    axis: 'rip',
    coord: W - trim,
    start: 0,
    end: H,
    length: H,
    parentRect: { ...cur },
    removedRect: { x: W - trim, y: 0, w: trim, h: H },
    remainingRect: { ...rightRem },
  });
  cur = rightRem;

  // 3. Top edge trim (crosscut along trimmed width W - 2*trim)
  const topRem = { x: trim, y: trim, w: W - 2 * trim, h: H - trim };
  cuts.push({
    phase: 'trim',
    step: 3,
    edge: 'top',
    axis: 'crosscut',
    coord: trim,
    start: trim,
    end: W - trim,
    length: W - 2 * trim,
    parentRect: { ...cur },
    removedRect: { x: trim, y: 0, w: W - 2 * trim, h: trim },
    remainingRect: { ...topRem },
  });
  cur = topRem;

  // 4. Bottom edge trim (crosscut along trimmed width W - 2*trim)
  const bottomRem = { x: trim, y: trim, w: W - 2 * trim, h: H - 2 * trim };
  cuts.push({
    phase: 'trim',
    step: 4,
    edge: 'bottom',
    axis: 'crosscut',
    coord: H - trim,
    start: trim,
    end: W - trim,
    length: W - 2 * trim,
    parentRect: { ...cur },
    removedRect: { x: trim, y: H - trim, w: W - 2 * trim, h: trim },
    remainingRect: { ...bottomRem },
  });

  return cuts;
}

function rectKey(r) {
  return `${r.x},${r.y},${r.w},${r.h}`;
}

function rectsEqual(a, b) {
  return a && b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/**
 * Execute a single through-cut on a parent rectangle, returning childA, kerfRect, childB, and cut record.
 * Never charges a cut to an already finished edge (offset must satisfy 0 < offset < parentSpan).
 */
export function makeCutOnRect(parent, axis, offset, kerf, note = '') {
  if (axis === 'rip') {
    if (offset <= 0 || offset >= parent.w) {
      throw new Error(`Invalid rip offset ${offset} on parent width ${parent.w}`);
    }
    const remSpan = parent.w - offset;
    const kerfUsed = Math.min(kerf, remSpan);
    const childA = { x: parent.x, y: parent.y, w: offset, h: parent.h };
    const kerfRect =
      kerfUsed > 0
        ? { x: parent.x + offset, y: parent.y, w: kerfUsed, h: parent.h }
        : null;
    const childBWidth = remSpan - kerfUsed;
    const childB =
      childBWidth > 0
        ? { x: parent.x + offset + kerfUsed, y: parent.y, w: childBWidth, h: parent.h }
        : null;
    return {
      cut: {
        phase: 'production',
        axis: 'rip',
        coord: parent.x + offset,
        offset,
        start: parent.y,
        end: parent.y + parent.h,
        length: parent.h,
        kerf: kerfUsed,
        parentRect: { ...parent },
        childA,
        childB,
        kerfRect,
        note,
      },
      childA,
      childB,
      kerfRect,
    };
  } else if (axis === 'crosscut') {
    if (offset <= 0 || offset >= parent.h) {
      throw new Error(`Invalid crosscut offset ${offset} on parent height ${parent.h}`);
    }
    const remSpan = parent.h - offset;
    const kerfUsed = Math.min(kerf, remSpan);
    const childA = { x: parent.x, y: parent.y, w: parent.w, h: offset };
    const kerfRect =
      kerfUsed > 0
        ? { x: parent.x, y: parent.y + offset, w: parent.w, h: kerfUsed }
        : null;
    const childBHeight = remSpan - kerfUsed;
    const childB =
      childBHeight > 0
        ? { x: parent.x, y: parent.y + offset + kerfUsed, w: parent.w, h: childBHeight }
        : null;
    return {
      cut: {
        phase: 'production',
        axis: 'crosscut',
        coord: parent.y + offset,
        offset,
        start: parent.x,
        end: parent.x + parent.w,
        length: parent.w,
        kerf: kerfUsed,
        parentRect: { ...parent },
        childA,
        childB,
        kerfRect,
        note,
      },
      childA,
      childB,
      kerfRect,
    };
  }
  throw new Error(`Unknown cut axis: ${axis}`);
}

/**
 * Independently replay every trim cut and production cut on live parent rectangles,
 * validate bounds, kerf, non-overlap, grain/rotation constraints, and exact area conservation,
 * and compute all metrics strictly from the verified replay.
 */
export function verifyAndMeasurePlan(rawPlan, spec) {
  const { W, H, trim, kerf, parts } = spec;
  const usableW = W - 2 * trim;
  const usableH = H - 2 * trim;
  const errors = [];

  if (usableW <= 0 || usableH <= 0) {
    return { valid: false, errors: ['Trim consumes the entire sheet.'] };
  }

  const partMap = new Map();
  for (const p of parts) partMap.set(p.uid, p);
  const seenUids = new Set();

  let totalRawArea = 0;
  let totalUsableArea = 0;
  let totalTrimArea = 0;
  let totalPlacedArea = 0;
  let totalProdKerfArea = 0;
  let totalReusableArea = 0;
  let totalScrapArea = 0;
  let largestReusableArea = 0;

  let trimCutCount = 0;
  let productionCutCount = 0;
  let ripCutCount = 0;
  let crosscutCount = 0;
  let fullLengthRipCount = 0;
  let longestProductionCutTicks = 0;
  let longestOverallCutTicks = 0;
  let trimCutDistanceTicks = 0;
  let productionCutDistanceTicks = 0;

  const verifiedSheets = [];

  for (let sIdx = 0; sIdx < rawPlan.sheets.length; sIdx++) {
    const rawSheet = rawPlan.sheets[sIdx];
    const sheetRawArea = W * H;
    const sheetUsableArea = usableW * usableH;
    const sheetTrimArea = sheetRawArea - sheetUsableArea;

    // 1. Replay trim cuts from raw sheet {0, 0, W, H}
    const trimCuts = buildTrimCuts(W, H, trim);
    let currentUsable = { x: 0, y: 0, w: W, h: H };
    let sheetTrimDist = 0;
    for (const tc of trimCuts) {
      if (!rectsEqual(tc.parentRect, currentUsable)) {
        errors.push(`Sheet ${sIdx + 1}: trim cut ${tc.step} parent mismatch.`);
      }
      currentUsable = tc.remainingRect;
      sheetTrimDist += tc.length;
      if (tc.length > longestOverallCutTicks) longestOverallCutTicks = tc.length;
    }
    const expectedUsable = { x: trim, y: trim, w: usableW, h: usableH };
    if (!rectsEqual(currentUsable, expectedUsable)) {
      errors.push(`Sheet ${sIdx + 1}: usable sheet after trim does not match expected bounds.`);
    }

    // 2. Replay production cuts against live rectangles
    const liveRects = new Map();
    liveRects.set(rectKey(expectedUsable), { ...expectedUsable });

    let sheetProdKerfArea = 0;
    let sheetProdDist = 0;
    let sheetRips = 0;
    let sheetCrosscuts = 0;
    let sheetFullLengthRips = 0;
    let sheetLongestProd = 0;

    const verifiedProdCuts = [];
    const prodCuts = rawSheet.productionCuts || [];

    for (let cIdx = 0; cIdx < prodCuts.length; cIdx++) {
      const c = prodCuts[cIdx];
      const pKey = rectKey(c.parentRect);
      const liveParent = liveRects.get(pKey);
      if (!liveParent) {
        errors.push(`Sheet ${sIdx + 1}: production cut #${cIdx + 1} references non-live parent ${pKey}.`);
        continue;
      }

      const span = c.axis === 'rip' ? liveParent.w : liveParent.h;
      const offset = c.axis === 'rip' ? c.coord - liveParent.x : c.coord - liveParent.y;

      if (offset <= 0 || offset >= span) {
        errors.push(
          `Sheet ${sIdx + 1}: production cut #${cIdx + 1} (${c.axis}) at offset ${offset} is on or outside parent edge (span ${span}).`
        );
        continue;
      }

      const replayed = makeCutOnRect(liveParent, c.axis, offset, kerf, c.note || '');
      const rc = replayed.cut;
      const isFullLengthRip = rc.axis === 'rip' && rc.length === usableH;

      liveRects.delete(pKey);
      liveRects.set(rectKey(replayed.childA), replayed.childA);
      if (replayed.childB) {
        liveRects.set(rectKey(replayed.childB), replayed.childB);
      }

      if (replayed.kerfRect) {
        sheetProdKerfArea += replayed.kerfRect.w * replayed.kerfRect.h;
      }

      sheetProdDist += rc.length;
      if (rc.axis === 'rip') {
        sheetRips++;
        if (isFullLengthRip) sheetFullLengthRips++;
      } else {
        sheetCrosscuts++;
      }
      if (rc.length > sheetLongestProd) sheetLongestProd = rc.length;
      if (rc.length > longestProductionCutTicks) longestProductionCutTicks = rc.length;
      if (rc.length > longestOverallCutTicks) longestOverallCutTicks = rc.length;

      verifiedProdCuts.push({
        ...rc,
        step: cIdx + 1,
        isFullLengthRip,
      });
    }

    // 3. Match placements to terminal live rectangles
    const verifiedPlacements = [];
    let sheetPlacedArea = 0;
    for (const pl of rawSheet.placements || []) {
      const orig = partMap.get(pl.uid);
      if (!orig) {
        errors.push(`Sheet ${sIdx + 1}: placed unknown part uid ${pl.uid}.`);
        continue;
      }
      if (seenUids.has(pl.uid)) {
        errors.push(`Sheet ${sIdx + 1}: duplicate placement of part uid ${pl.uid}.`);
        continue;
      }
      seenUids.add(pl.uid);

      // Bounds check
      if (
        pl.x < trim ||
        pl.y < trim ||
        pl.x + pl.w > W - trim ||
        pl.y + pl.h > H - trim
      ) {
        errors.push(`Sheet ${sIdx + 1}: part ${pl.name} exceeds usable bounds.`);
      }

      // Dimension & rotation check
      const exactNormal = pl.w === orig.w && pl.h === orig.h;
      const exactRotated = orig.rotate && pl.w === orig.h && pl.h === orig.w;
      if (!exactNormal && !exactRotated) {
        errors.push(
          `Sheet ${sIdx + 1}: part ${pl.name} has invalid dimensions or unauthorized rotation (${pl.w}x${pl.h} vs ${orig.w}x${orig.h}, rotate=${orig.rotate}).`
        );
      }

      // Exact terminal rectangle match
      const plKey = rectKey(pl);
      if (!liveRects.has(plKey)) {
        errors.push(`Sheet ${sIdx + 1}: part ${pl.name} at ${plKey} does not match an uncut terminal rectangle.`);
      } else {
        liveRects.delete(plKey);
      }

      // Pairwise non-overlap check
      for (const prev of verifiedPlacements) {
        if (rectsOverlap(prev, pl)) {
          errors.push(`Sheet ${sIdx + 1}: overlap between ${prev.name} and ${pl.name}.`);
        }
      }

      sheetPlacedArea += pl.w * pl.h;
      verifiedPlacements.push({
        ...orig,
        x: pl.x,
        y: pl.y,
        w: pl.w,
        h: pl.h,
        rotated: !exactNormal && exactRotated,
      });
    }

    // 4. Classify remaining live rectangles as reusable offcuts vs scrap
    const remnants = [];
    let sheetReusableArea = 0;
    let sheetScrapArea = 0;
    for (const r of liveRects.values()) {
      const area = r.w * r.h;
      const reusable = isReusableRemnant(r.w, r.h);
      if (reusable) {
        sheetReusableArea += area;
        if (area > largestReusableArea) largestReusableArea = area;
      } else {
        sheetScrapArea += area;
      }
      remnants.push({ ...r, areaSqTicks: area, reusable });
    }
    remnants.sort((a, b) => b.areaSqTicks - a.areaSqTicks || a.y - b.y || a.x - b.x);

    // 5. Exact area conservation check
    const accountedArea =
      sheetTrimArea + sheetPlacedArea + sheetProdKerfArea + sheetReusableArea + sheetScrapArea;
    if (accountedArea !== sheetRawArea) {
      errors.push(
        `Sheet ${sIdx + 1}: area conservation failed (${accountedArea} !== ${sheetRawArea}).`
      );
    }

    totalRawArea += sheetRawArea;
    totalUsableArea += sheetUsableArea;
    totalTrimArea += sheetTrimArea;
    totalPlacedArea += sheetPlacedArea;
    totalProdKerfArea += sheetProdKerfArea;
    totalReusableArea += sheetReusableArea;
    totalScrapArea += sheetScrapArea;

    trimCutCount += trimCuts.length;
    productionCutCount += verifiedProdCuts.length;
    ripCutCount += sheetRips;
    crosscutCount += sheetCrosscuts;
    fullLengthRipCount += sheetFullLengthRips;
    trimCutDistanceTicks += sheetTrimDist;
    productionCutDistanceTicks += sheetProdDist;

    verifiedSheets.push({
      index: sIdx + 1,
      W,
      H,
      trim,
      usableW,
      usableH,
      trimCuts,
      productionCuts: verifiedProdCuts,
      placements: verifiedPlacements,
      remnants,
      metrics: {
        rawAreaSqTicks: sheetRawArea,
        usableAreaSqTicks: sheetUsableArea,
        trimAreaSqTicks: sheetTrimArea,
        placedAreaSqTicks: sheetPlacedArea,
        productionKerfAreaSqTicks: sheetProdKerfArea,
        reusableOffcutAreaSqTicks: sheetReusableArea,
        scrapAreaSqTicks: sheetScrapArea,
        utilizationOriginalPct: (100 * sheetPlacedArea) / sheetRawArea,
        utilizationUsablePct: (100 * sheetPlacedArea) / sheetUsableArea,
        trimCutCount: trimCuts.length,
        productionCutCount: verifiedProdCuts.length,
        totalCutCount: trimCuts.length + verifiedProdCuts.length,
        ripCutCount: sheetRips,
        crosscutCount: sheetCrosscuts,
        fullLengthRipCount: sheetFullLengthRips,
        longestProductionCutTicks: sheetLongestProd,
        productionCutDistanceTicks: sheetProdDist,
        trimCutDistanceTicks: sheetTrimDist,
        totalCutDistanceTicks: sheetProdDist + sheetTrimDist,
      },
    });
  }

  const unplaced = parts.filter((p) => !seenUids.has(p.uid));
  const irrecoverableLossSqTicks = totalTrimArea + totalProdKerfArea + totalScrapArea;

  return {
    valid: errors.length === 0,
    errors,
    strategyId: rawPlan.strategyId,
    strategyLabel: rawPlan.strategyLabel,
    strategyFamily: rawPlan.strategyFamily || 'guillotine',
    sheets: verifiedSheets,
    unplaced,
    metrics: {
      sheetsUsed: verifiedSheets.length,
      requestedCount: parts.length,
      placedCount: seenUids.size,
      unplacedCount: unplaced.length,
      rawAreaSqTicks: totalRawArea,
      usableAreaSqTicks: totalUsableArea,
      trimAreaSqTicks: totalTrimArea,
      placedAreaSqTicks: totalPlacedArea,
      productionKerfAreaSqTicks: totalProdKerfArea,
      reusableOffcutAreaSqTicks: totalReusableArea,
      scrapAreaSqTicks: totalScrapArea,
      irrecoverableLossSqTicks,
      largestReusableAreaSqTicks: largestReusableArea,
      utilizationOriginalPct: totalRawArea ? (100 * totalPlacedArea) / totalRawArea : 0,
      utilizationUsablePct: totalUsableArea ? (100 * totalPlacedArea) / totalUsableArea : 0,
      trimCutCount,
      productionCutCount,
      totalCutCount: trimCutCount + productionCutCount,
      ripCutCount,
      crosscutCount,
      fullLengthRipCount,
      longestProductionCutTicks,
      longestOverallCutTicks,
      trimCutDistanceTicks,
      productionCutDistanceTicks,
      totalCutDistanceTicks: trimCutDistanceTicks + productionCutDistanceTicks,
    },
  };
}

// ============================================================================
// DETERMINISTIC CANDIDATE GENERATORS
// ============================================================================

function getPartOrientations(part, turnedFirst) {
  const opts = [{ w: part.w, h: part.h, rotated: false }];
  if (part.rotate && part.w !== part.h) {
    opts.push({ w: part.h, h: part.w, rotated: true });
  }
  if (turnedFirst && opts.length > 1) opts.reverse();
  return opts;
}

/**
 * Helper: place a part (w, h) at top-left of free rect r using specified splitOrder.
 * Emits exact guillotine cuts (0, 1, or 2) and returns remaining free rectangles.
 */
function placePartInRect(r, w, h, kerf, splitOrder, cutsOut) {
  const needRip = r.w > w;
  const needCross = r.h > h;

  if (!needRip && !needCross) {
    return [];
  }
  if (needRip && !needCross) {
    const res = makeCutOnRect(r, 'rip', w, kerf);
    cutsOut.push(res.cut);
    return res.childB ? [res.childB] : [];
  }
  if (!needRip && needCross) {
    const res = makeCutOnRect(r, 'crosscut', h, kerf);
    cutsOut.push(res.cut);
    return res.childB ? [res.childB] : [];
  }

  // Both rip and crosscut needed
  const dw = Math.max(0, r.w - w - kerf);
  const dh = Math.max(0, r.h - h - kerf);
  let ripFirst;
  if (splitOrder === 'rip-first') ripFirst = true;
  else if (splitOrder === 'crosscut-first') ripFirst = false;
  else if (splitOrder === 'short-axis') ripFirst = dw * r.h < dh * r.w;
  else ripFirst = dw * r.h >= dh * r.w; // max-area (baseline rule)

  const newFree = [];
  if (ripFirst) {
    const c1 = makeCutOnRect(r, 'rip', w, kerf);
    cutsOut.push(c1.cut);
    if (c1.childB) newFree.push(c1.childB);
    const c2 = makeCutOnRect(c1.childA, 'crosscut', h, kerf);
    cutsOut.push(c2.cut);
    if (c2.childB) newFree.push(c2.childB);
  } else {
    const c1 = makeCutOnRect(r, 'crosscut', h, kerf);
    cutsOut.push(c1.cut);
    if (c1.childB) newFree.push(c1.childB);
    const c2 = makeCutOnRect(c1.childA, 'rip', w, kerf);
    cutsOut.push(c2.cut);
    if (c2.childB) newFree.push(c2.childB);
  }
  return newFree;
}

/**
 * Generator 1: Guillotine Free-Rect Packer (preserves baseline + adds split orders & fit heuristics).
 */
function runGuillotineFreeRect(orderedParts, spec, opts, budget) {
  const { W, H, trim, kerf, limit } = spec;
  const usableW = W - 2 * trim;
  const usableH = H - 2 * trim;
  const { splitOrder, fitRule, turnedFirst, strategyId, strategyLabel } = opts;

  const sheets = [];
  for (const p of orderedParts) {
    const orientations = getPartOrientations(p, turnedFirst);
    let best = null;

    const considerSheet = (sheet, sIdx) => {
      for (let i = 0; i < sheet.free.length; i++) {
        const r = sheet.free[i];
        for (const ori of orientations) {
          budget.ops++;
          if (ori.w > r.w || ori.h > r.h) continue;
          let primary;
          let secondary = r.w * r.h - ori.w * ori.h;
          if (fitRule === 'best-short-side') {
            primary = Math.min(r.w - ori.w, r.h - ori.h);
          } else if (fitRule === 'best-width') {
            primary = r.w - ori.w;
          } else if (fitRule === 'best-height') {
            primary = r.h - ori.h;
          } else {
            primary = secondary;
          }
          if (
            !best ||
            primary < best.primary ||
            (primary === best.primary && secondary < best.secondary) ||
            (primary === best.primary && secondary === best.secondary && sIdx < best.sIdx)
          ) {
            best = { sheet, sIdx, r, i, w: ori.w, h: ori.h, rotated: ori.rotated, primary, secondary };
          }
        }
      }
    };

    for (let sIdx = 0; sIdx < sheets.length; sIdx++) {
      considerSheet(sheets[sIdx], sIdx);
    }

    if (!best && sheets.length < limit) {
      const sheet = {
        free: [{ x: trim, y: trim, w: usableW, h: usableH }],
        placements: [],
        productionCuts: [],
      };
      considerSheet(sheet, sheets.length);
      if (best) sheets.push(sheet);
    }

    if (!best) continue;

    const { sheet, r, i, w, h, rotated } = best;
    sheet.free.splice(i, 1);
    const newFree = placePartInRect(r, w, h, kerf, splitOrder, sheet.productionCuts);
    for (const nf of newFree) sheet.free.push(nf);
    sheet.placements.push({
      uid: p.uid,
      name: p.name,
      x: r.x,
      y: r.y,
      w,
      h,
      rotated,
    });
  }

  return {
    strategyId,
    strategyLabel,
    strategyFamily: splitOrder === 'crosscut-first' ? 'crosscut-first' : 'rip-first',
    sheets,
  };
}

/**
 * Generator 2: Rip-First Column Strip Packer.
 * Rips full-length vertical strips of fixed width, then crosscuts parts out of each strip.
 * Naturally produces clean shop-floor rip-first plans (like Reference Layout A).
 */
function runRipFirstStrips(parts, spec, opts, budget) {
  const { W, H, trim, kerf, limit } = spec;
  const usableW = W - 2 * trim;
  const usableH = H - 2 * trim;
  const { sortMode, turnedFirst, strategyId, strategyLabel } = opts;

  const oriented = parts.map((p) => {
    const oris = getPartOrientations(p, turnedFirst);
    return { p, w: oris[0].w, h: oris[0].h, rotated: oris[0].rotated, alt: oris[1] || null };
  });

  // Sort items deterministically
  oriented.sort((a, b) => {
    if (sortMode === 'height-desc') return b.h - a.h || b.w - a.w || a.p.origIdx - b.p.origIdx;
    if (sortMode === 'width-desc') return b.w - a.w || b.h - a.h || a.p.origIdx - b.p.origIdx;
    return b.w * b.h - a.w * a.h || b.h - a.h || a.p.origIdx - b.p.origIdx;
  });

  // Assign items to sheets of vertical strips
  const sheetModels = [];

  for (const item of oriented) {
    let best = null;
    const tryOrientations = [{ w: item.w, h: item.h, rotated: item.rotated }];
    if (item.alt) tryOrientations.push({ w: item.alt.w, h: item.alt.h, rotated: item.alt.rotated });

    for (let sIdx = 0; sIdx < sheetModels.length; sIdx++) {
      const sm = sheetModels[sIdx];
      for (let cIdx = 0; cIdx < sm.strips.length; cIdx++) {
        const st = sm.strips[cIdx];
        for (const ori of tryOrientations) {
          budget.ops++;
          if (ori.w > st.w) continue;
          const neededH = st.items.length === 0 ? ori.h : kerf + ori.h;
          if (st.usedH + neededH > usableH) continue;
          const widthWaste = st.w - ori.w;
          const remH = usableH - (st.usedH + neededH);
          // Prefer exact width match, then tightest remaining height (Best-Fit Decreasing)
          const scoreA = widthWaste;
          const scoreB = remH;
          if (
            !best ||
            scoreA < best.scoreA ||
            (scoreA === best.scoreA && scoreB < best.scoreB)
          ) {
            best = { type: 'existing-strip', sIdx, cIdx, ori, scoreA, scoreB };
          }
        }
      }
      // Also check opening a new strip on this sheet
      if (!best) {
        for (const ori of tryOrientations) {
          budget.ops++;
          if (ori.h > usableH) continue;
          const neededW = sm.strips.length === 0 ? ori.w : kerf + ori.w;
          if (sm.usedW + neededW <= usableW) {
            best = { type: 'new-strip', sIdx, ori, scoreA: 0, scoreB: usableW - (sm.usedW + neededW) };
            break;
          }
        }
      }
    }

    if (!best && sheetModels.length < limit) {
      for (const ori of tryOrientations) {
        budget.ops++;
        if (ori.w <= usableW && ori.h <= usableH) {
          best = { type: 'new-sheet', ori };
          break;
        }
      }
    }

    if (!best) continue;

    if (best.type === 'existing-strip') {
      const st = sheetModels[best.sIdx].strips[best.cIdx];
      st.usedH += (st.items.length === 0 ? 0 : kerf) + best.ori.h;
      st.items.push({ p: item.p, w: best.ori.w, h: best.ori.h, rotated: best.ori.rotated });
    } else if (best.type === 'new-strip') {
      const sm = sheetModels[best.sIdx];
      sm.usedW += (sm.strips.length === 0 ? 0 : kerf) + best.ori.w;
      sm.strips.push({
        w: best.ori.w,
        usedH: best.ori.h,
        items: [{ p: item.p, w: best.ori.w, h: best.ori.h, rotated: best.ori.rotated }],
      });
    } else if (best.type === 'new-sheet') {
      sheetModels.push({
        usedW: best.ori.w,
        strips: [
          {
            w: best.ori.w,
            usedH: best.ori.h,
            items: [{ p: item.p, w: best.ori.w, h: best.ori.h, rotated: best.ori.rotated }],
          },
        ],
      });
    }
  }

  // Convert sheetModels into exact guillotine cut sequences
  const sheets = sheetModels.map((sm) => {
    const productionCuts = [];
    const placements = [];
    let remSheet = { x: trim, y: trim, w: usableW, h: usableH };
    const stripRects = [];

    // Phase 1: Rip all strips
    for (let i = 0; i < sm.strips.length; i++) {
      const st = sm.strips[i];
      if (remSheet.w > st.w) {
        const res = makeCutOnRect(remSheet, 'rip', st.w, kerf, `Rip strip ${i + 1}`);
        productionCuts.push(res.cut);
        stripRects.push({ rect: res.childA, items: st.items });
        remSheet = res.childB;
      } else {
        stripRects.push({ rect: remSheet, items: st.items });
        remSheet = null;
      }
    }

    // Phase 2: Crosscut each strip into its parts (and secondary rip if narrower)
    for (const sr of stripRects) {
      let curStrip = sr.rect;
      for (const it of sr.items) {
        let pieceRect;
        if (curStrip.h > it.h) {
          const res = makeCutOnRect(curStrip, 'crosscut', it.h, kerf);
          productionCuts.push(res.cut);
          pieceRect = res.childA;
          curStrip = res.childB;
        } else {
          pieceRect = curStrip;
          curStrip = null;
        }
        if (pieceRect.w > it.w) {
          const res = makeCutOnRect(pieceRect, 'rip', it.w, kerf);
          productionCuts.push(res.cut);
          pieceRect = res.childA;
        }
        placements.push({
          uid: it.p.uid,
          name: it.p.name,
          x: pieceRect.x,
          y: pieceRect.y,
          w: it.w,
          h: it.h,
          rotated: it.rotated,
        });
      }
    }

    return { placements, productionCuts };
  });

  return {
    strategyId,
    strategyLabel,
    strategyFamily: 'rip-first',
    sheets,
  };
}

/**
 * Helper: Pack a sub-panel (whose height < usableH, or any panel) with parts using either
 * rip-first strip breakdown or crosscut-first row breakdown.
 * Specifically handles mixed-height sub-panels (like Reference Layout B's 47.5 x 45.875 panel
 * containing 2 A's of 15.5x38 and 1 C of 15.5x17.875) by grouping equal-height parts into
 * a shared panel that is crosscut once and ripped into parts!
 */
function packSubPanelSmallShop(panelRect, subItems, kerf, variant, cutsOut, placementsOut) {
  // Group subItems by height (exact height groups)
  const heightGroups = new Map();
  for (const it of subItems) {
    if (!heightGroups.has(it.h)) heightGroups.set(it.h, []);
    heightGroups.get(it.h).push(it);
  }
  const groups = [...heightGroups.entries()].map(([h, items]) => ({
    h,
    items,
    totalW: items.reduce((sum, it, idx) => sum + it.w + (idx > 0 ? kerf : 0), 0),
  }));

  // Check if all items fit side-by-side horizontally across panelRect.w
  const totalRowW = subItems.reduce((sum, it, idx) => sum + it.w + (idx > 0 ? kerf : 0), 0);
  const maxH = Math.max(...subItems.map((it) => it.h));

  if (totalRowW <= panelRect.w && maxH <= panelRect.h) {
    if (variant === 'subpanel-rip-short-first' && groups.length > 1) {
      // Sort groups by shortest height first (or narrowest group first) so we rip off
      // the shorter group's strip first, then crosscut the wider remaining panel to its height!
      groups.sort((a, b) => a.h - b.h || a.totalW - b.totalW);
      let curPanel = panelRect;
      for (let gIdx = 0; gIdx < groups.length; gIdx++) {
        const grp = groups[gIdx];
        const isLast = gIdx === groups.length - 1;
        let grpPanel;
        if (!isLast && curPanel.w > grp.totalW) {
          const res = makeCutOnRect(curPanel, 'rip', grp.totalW, kerf);
          cutsOut.push(res.cut);
          grpPanel = res.childA;
          curPanel = res.childB;
        } else {
          grpPanel = curPanel;
          curPanel = null;
        }
        // Crosscut grpPanel to grp.h if taller
        let sizedPanel = grpPanel;
        if (sizedPanel.h > grp.h) {
          const res = makeCutOnRect(sizedPanel, 'crosscut', grp.h, kerf);
          cutsOut.push(res.cut);
          sizedPanel = res.childA;
        }
        // Rip individual parts from sizedPanel
        let remRow = sizedPanel;
        for (const it of grp.items) {
          let pRect;
          if (remRow.w > it.w) {
            const res = makeCutOnRect(remRow, 'rip', it.w, kerf);
            cutsOut.push(res.cut);
            pRect = res.childA;
            remRow = res.childB;
          } else {
            pRect = remRow;
            remRow = null;
          }
          placementsOut.push({
            uid: it.p.uid,
            name: it.p.name,
            x: pRect.x,
            y: pRect.y,
            w: it.w,
            h: it.h,
            rotated: it.rotated,
          });
        }
      }
      return true;
    }

    // Standard crosscut-then-rip row
    let rowRect = panelRect;
    if (rowRect.h > maxH) {
      const res = makeCutOnRect(rowRect, 'crosscut', maxH, kerf);
      cutsOut.push(res.cut);
      rowRect = res.childA;
    }
    let remRow = rowRect;
    for (const it of subItems) {
      let pieceRect;
      if (remRow.w > it.w) {
        const res = makeCutOnRect(remRow, 'rip', it.w, kerf);
        cutsOut.push(res.cut);
        pieceRect = res.childA;
        remRow = res.childB;
      } else {
        pieceRect = remRow;
        remRow = null;
      }
      if (pieceRect.h > it.h) {
        const res = makeCutOnRect(pieceRect, 'crosscut', it.h, kerf);
        cutsOut.push(res.cut);
        pieceRect = res.childA;
      }
      placementsOut.push({
        uid: it.p.uid,
        name: it.p.name,
        x: pieceRect.x,
        y: pieceRect.y,
        w: it.w,
        h: it.h,
        rotated: it.rotated,
      });
    }
    return true;
  }

  return false;
}

/**
 * Generator 3: Crosscut-First Horizontal Row / Shelf Packer (Small Shop Engine).
 * Crosscuts full-width horizontal rows off the sheet first, then rips parts from each row.
 * Evaluates multiple row-formation and row-ordering strategies, plus sub-panel optimization
 * on the final mixed-height panel.
 */
function runCrosscutFirstShelves(parts, spec, opts, budget) {
  const { W, H, trim, kerf, limit } = spec;
  const usableW = W - 2 * trim;
  const usableH = H - 2 * trim;
  const { rowSort, subPanelVariant, turnedFirst, strategyId, strategyLabel } = opts;

  const items = parts.map((p) => {
    const oris = getPartOrientations(p, turnedFirst);
    return { p, w: oris[0].w, h: oris[0].h, rotated: oris[0].rotated, alt: oris[1] || null };
  });

  // Sort parts for shelf formation
  if (rowSort === 'height-desc') {
    items.sort((a, b) => b.h - a.h || b.w - a.w || a.p.origIdx - b.p.origIdx);
  } else if (rowSort === 'height-asc') {
    items.sort((a, b) => a.h - b.h || b.w - a.w || a.p.origIdx - b.p.origIdx);
  } else if (rowSort === 'equal-height-fill') {
    // Extract complete full-width rows of identical-height pieces first,
    // then sort leftover pieces by height descending so taller pieces open the final mixed row
    // and shorter leftover pieces nest cleanly beside them.
    const byH = new Map();
    for (const it of items) {
      if (!byH.has(it.h)) byH.set(it.h, []);
      byH.get(it.h).push(it);
    }
    const fullRowGroups = [];
    const leftovers = [];
    for (const [h, list] of byH.entries()) {
      const sortedList = [...list].sort((a, b) => b.w - a.w || a.p.origIdx - b.p.origIdx);
      let idx = 0;
      while (idx < sortedList.length) {
        let rowW = 0;
        const rowChunk = [];
        while (idx < sortedList.length) {
          const cand = sortedList[idx];
          const add = rowChunk.length === 0 ? cand.w : kerf + cand.w;
          if (rowW + add <= usableW) {
            rowW += add;
            rowChunk.push(cand);
            idx++;
          } else {
            if (rowChunk.length === 0) {
              leftovers.push(cand);
              idx++;
            }
            break;
          }
        }
        // Treat a chunk as a strong uniform row if it uses >= 70% of usable width and has >= 2 pieces
        if (rowChunk.length >= 2 && rowW * 10 >= usableW * 7) {
          fullRowGroups.push({ h, rowW, items: rowChunk });
        } else {
          leftovers.push(...rowChunk);
        }
      }
    }
    fullRowGroups.sort((a, b) => b.rowW - a.rowW || b.h - a.h);
    leftovers.sort((a, b) => b.h - a.h || b.w - a.w || a.p.origIdx - b.p.origIdx);
    items.length = 0;
    for (const g of fullRowGroups) items.push(...g.items);
    items.push(...leftovers);
  } else {
    // area-desc
    items.sort((a, b) => b.w * b.h - a.w * a.h || b.h - a.h || a.p.origIdx - b.p.origIdx);
  }

  const sheetModels = [];

  for (const item of items) {
    let best = null;
    const tryOris = [{ w: item.w, h: item.h, rotated: item.rotated }];
    if (item.alt) tryOris.push({ w: item.alt.w, h: item.alt.h, rotated: item.alt.rotated });

    for (let sIdx = 0; sIdx < sheetModels.length; sIdx++) {
      const sm = sheetModels[sIdx];
      for (let rIdx = 0; rIdx < sm.rows.length; rIdx++) {
        const row = sm.rows[rIdx];
        for (const ori of tryOris) {
          budget.ops++;
          if (ori.h > row.h) continue;
          const neededW = row.items.length === 0 ? ori.w : kerf + ori.w;
          if (row.usedW + neededW > usableW) continue;
          const heightWaste = row.h - ori.h;
          const remW = usableW - (row.usedW + neededW);
          if (
            !best ||
            heightWaste < best.heightWaste ||
            (heightWaste === best.heightWaste && remW < best.remW)
          ) {
            best = { type: 'existing-row', sIdx, rIdx, ori, heightWaste, remW };
          }
        }
      }
      if (!best) {
        for (const ori of tryOris) {
          budget.ops++;
          if (ori.w > usableW) continue;
          const neededH = sm.rows.length === 0 ? ori.h : kerf + ori.h;
          if (sm.usedH + neededH <= usableH) {
            best = { type: 'new-row', sIdx, ori, heightWaste: 0, remW: usableW - ori.w };
            break;
          }
        }
      }
    }

    if (!best && sheetModels.length < limit) {
      for (const ori of tryOris) {
        budget.ops++;
        if (ori.w <= usableW && ori.h <= usableH) {
          best = { type: 'new-sheet', ori };
          break;
        }
      }
    }

    if (!best) continue;

    if (best.type === 'existing-row') {
      const row = sheetModels[best.sIdx].rows[best.rIdx];
      row.usedW += (row.items.length === 0 ? 0 : kerf) + best.ori.w;
      row.items.push({ p: item.p, w: best.ori.w, h: best.ori.h, rotated: best.ori.rotated });
    } else if (best.type === 'new-row') {
      const sm = sheetModels[best.sIdx];
      sm.usedH += (sm.rows.length === 0 ? 0 : kerf) + best.ori.h;
      sm.rows.push({
        h: best.ori.h,
        usedW: best.ori.w,
        items: [{ p: item.p, w: best.ori.w, h: best.ori.h, rotated: best.ori.rotated }],
      });
    } else if (best.type === 'new-sheet') {
      sheetModels.push({
        usedH: best.ori.h,
        rows: [
          {
            h: best.ori.h,
            usedW: best.ori.w,
            items: [{ p: item.p, w: best.ori.w, h: best.ori.h, rotated: best.ori.rotated }],
          },
        ],
      });
    }
  }

  // Convert each sheet model into an exact guillotine cut sequence
  const sheets = sheetModels.map((sm) => {
    const productionCuts = [];
    const placements = [];

    // Order uniform-height rows first so any mixed-height row sits in the final shortened panel
    const orderedRows = [...sm.rows].sort((a, b) => {
      const aMixed = new Set(a.items.map((x) => x.h)).size > 1 ? 1 : 0;
      const bMixed = new Set(b.items.map((x) => x.h)).size > 1 ? 1 : 0;
      return aMixed - bMixed;
    });

    let remSheet = { x: trim, y: trim, w: usableW, h: usableH };
    const rowEntries = [];

    // Phase 1: Crosscut full-width rows (except possibly the last row if subPanelVariant handles it on remSheet!)
    for (let i = 0; i < orderedRows.length; i++) {
      const row = orderedRows[i];
      const isLast = i === orderedRows.length - 1;
      const isMixed = new Set(row.items.map((x) => x.h)).size > 1;
      if (isLast && isMixed && subPanelVariant === 'subpanel-rip-short-first' && remSheet.h < usableH) {
        // Leave remSheet intact so sub-panel rip-short-first can rip the shorter strip off remSheet first!
        rowEntries.push({ rect: remSheet, row, deferSubPanel: true });
        remSheet = null;
      } else if (remSheet.h > row.h) {
        const res = makeCutOnRect(remSheet, 'crosscut', row.h, kerf, `Crosscut row ${i + 1}`);
        productionCuts.push(res.cut);
        rowEntries.push({ rect: res.childA, row, deferSubPanel: false });
        remSheet = res.childB;
      } else {
        rowEntries.push({ rect: remSheet, row, deferSubPanel: false });
        remSheet = null;
      }
    }

    // Phase 2: Breakdown each row / sub-panel into parts
    // Execute deferred sub-panel cuts before ripping rows if that produces cleaner step ordering
    // (matches shop flow: break down large sheet panels first, then rip parts from strips/rows)
    const deferred = rowEntries.filter((e) => e.deferSubPanel);
    const standard = rowEntries.filter((e) => !e.deferSubPanel);

    // For deferred sub-panel, separate out the panel-sizing cuts (rip short strip, crosscut short part, crosscut wider panel)
    // and then rip the rows in order
    const ripStages = [];
    for (const entry of deferred) {
      // Group by height, shortest first
      const heightGroups = new Map();
      for (const it of entry.row.items) {
        if (!heightGroups.has(it.h)) heightGroups.set(it.h, []);
        heightGroups.get(it.h).push(it);
      }
      const groups = [...heightGroups.entries()]
        .map(([h, list]) => ({
          h,
          items: list,
          totalW: list.reduce((s, it, idx) => s + it.w + (idx > 0 ? kerf : 0), 0),
        }))
        .sort((a, b) => a.h - b.h || a.totalW - b.totalW);

      let curPanel = entry.rect;
      for (let gIdx = 0; gIdx < groups.length; gIdx++) {
        const grp = groups[gIdx];
        const isLastGrp = gIdx === groups.length - 1;
        let grpPanel;
        if (!isLastGrp && curPanel.w > grp.totalW) {
          const res = makeCutOnRect(curPanel, 'rip', grp.totalW, kerf);
          productionCuts.push(res.cut);
          grpPanel = res.childA;
          curPanel = res.childB;
        } else {
          grpPanel = curPanel;
          curPanel = null;
        }
        let sizedPanel = grpPanel;
        if (sizedPanel.h > grp.h) {
          const res = makeCutOnRect(sizedPanel, 'crosscut', grp.h, kerf);
          productionCuts.push(res.cut);
          sizedPanel = res.childA;
        }
        if (grp.items.length === 1 && sizedPanel.w === grp.items[0].w) {
          const it = grp.items[0];
          placements.push({
            uid: it.p.uid,
            name: it.p.name,
            x: sizedPanel.x,
            y: sizedPanel.y,
            w: it.w,
            h: it.h,
            rotated: it.rotated,
          });
        } else {
          ripStages.push({ rect: sizedPanel, items: grp.items });
        }
      }
    }

    // Rip standard rows first, then deferred rip stages
    for (const entry of standard) {
      packSubPanelSmallShop(
        entry.rect,
        entry.row.items,
        kerf,
        'standard',
        productionCuts,
        placements
      );
    }
    for (const st of ripStages) {
      packSubPanelSmallShop(
        st.rect,
        st.items,
        kerf,
        'standard',
        productionCuts,
        placements
      );
    }

    return { placements, productionCuts };
  });

  return {
    strategyId,
    strategyLabel,
    strategyFamily: 'crosscut-first',
    sheets,
  };
}

// ============================================================================
// RANKING & COMPARISON
// ============================================================================

export function comparePlansForMode(a, b, modeId) {
  const ma = a.metrics;
  const mb = b.metrics;

  // 1. Always minimize unplaced piece count
  if (ma.unplacedCount !== mb.unplacedCount) return ma.unplacedCount - mb.unplacedCount;
  // 2. Always minimize sheets used
  if (ma.sheetsUsed !== mb.sheetsUsed) return ma.sheetsUsed - mb.sheetsUsed;

  // 3. Mode-specific criteria (production passes only for cut counts & distances)
  if (modeId === 'small_shop') {
    if (ma.fullLengthRipCount !== mb.fullLengthRipCount) {
      return ma.fullLengthRipCount - mb.fullLengthRipCount;
    }
    if (ma.longestProductionCutTicks !== mb.longestProductionCutTicks) {
      return ma.longestProductionCutTicks - mb.longestProductionCutTicks;
    }
    if (ma.productionCutCount !== mb.productionCutCount) {
      return ma.productionCutCount - mb.productionCutCount;
    }
    if (ma.productionCutDistanceTicks !== mb.productionCutDistanceTicks) {
      return ma.productionCutDistanceTicks - mb.productionCutDistanceTicks;
    }
  } else if (modeId === 'fewest_cuts') {
    if (ma.productionCutCount !== mb.productionCutCount) {
      return ma.productionCutCount - mb.productionCutCount;
    }
    if (ma.productionCutDistanceTicks !== mb.productionCutDistanceTicks) {
      return ma.productionCutDistanceTicks - mb.productionCutDistanceTicks;
    }
  } else {
    // best_yield (default)
    if (ma.irrecoverableLossSqTicks !== mb.irrecoverableLossSqTicks) {
      return ma.irrecoverableLossSqTicks - mb.irrecoverableLossSqTicks;
    }
    if (ma.largestReusableAreaSqTicks !== mb.largestReusableAreaSqTicks) {
      return mb.largestReusableAreaSqTicks - ma.largestReusableAreaSqTicks;
    }
  }

  // 4. Deterministic tie-break by stable strategyId
  return a.strategyId.localeCompare(b.strategyId);
}

function layoutSignature(plan) {
  const m = plan.metrics;
  return JSON.stringify([
    m.sheetsUsed,
    m.placedCount,
    m.productionCutCount,
    m.ripCutCount,
    m.crosscutCount,
    m.fullLengthRipCount,
    m.longestProductionCutTicks,
    m.productionCutDistanceTicks,
    m.irrecoverableLossSqTicks,
    m.largestReusableAreaSqTicks,
  ]);
}

function buildTradeoffSummary(plan, modeId, allModeWinners) {
  const m = plan.metrics;
  const notes = [];
  if (m.fullLengthRipCount === 0) {
    notes.push(`0 full-length rips (longest production cut ${formatInches(m.longestProductionCutTicks)} in) — easier to handle on a small table saw or with a track saw.`);
  } else {
    notes.push(`${m.fullLengthRipCount} full-length ${m.fullLengthRipCount === 1 ? 'rip' : 'rips'} (longest production cut ${formatInches(m.longestProductionCutTicks)} in) — best if you have outfeed support or a track saw.`);
  }
  notes.push(
    `${m.productionCutCount} production cuts (${m.ripCutCount} rips, ${m.crosscutCount} crosscuts), ${formatInches(m.productionCutDistanceTicks)} in total cut distance.`
  );
  if (m.largestReusableAreaSqTicks > 0) {
    notes.push(
      `${formatAreaSqIn(m.reusableOffcutAreaSqTicks)} sq in reusable offcuts (largest: ${formatAreaSqIn(m.largestReusableAreaSqTicks)} sq in).`
    );
  } else {
    notes.push('No large reusable offcuts (≥ 6 × 6 in and ≥ 72 sq in).');
  }
  if (modeId === 'small_shop' && allModeWinners.best_yield) {
    const by = allModeWinners.best_yield.metrics;
    if (m.fullLengthRipCount < by.fullLengthRipCount) {
      notes.push(
        `Eliminates ${by.fullLengthRipCount - m.fullLengthRipCount} full-length ${by.fullLengthRipCount - m.fullLengthRipCount === 1 ? 'rip' : 'rips'} compared to Best Material Yield.`
      );
    }
  }
  return notes.join(' ');
}

/**
 * Main entry point: optimize cutlist across all deterministic candidates, verify every candidate,
 * and return the winning plan for the requested mode plus side-by-side comparison options.
 */
export function optimizeCutlist(input) {
  const { W, H, trim = 0, kerf = 0, limit = Infinity, mode = 'best_yield', parts: rawParts } = input;
  const usableW = W - 2 * trim;
  const usableH = H - 2 * trim;

  if (W <= 0 || H <= 0) throw new Error('Sheet width and length must be greater than zero.');
  if (usableW <= 0 || usableH <= 0) throw new Error('Trim consumes the entire sheet.');
  if (kerf < 0) throw new Error('Saw kerf cannot be negative.');
  if (!rawParts || !rawParts.length) throw new Error('Add at least one part.');
  if (rawParts.length > MAX_PIECES) throw new Error(`Use up to ${MAX_PIECES} pieces per plan.`);

  // Assign deterministic uids and origIdx
  const parts = rawParts.map((p, idx) => ({
    ...p,
    uid: p.uid ?? idx + 1,
    origIdx: idx,
  }));

  const anyRotatable = parts.some((p) => p.rotate && p.w !== p.h);
  const turnedModes = anyRotatable ? [false, true] : [false];

  const byArea = (a, b) => b.w * b.h - a.w * a.h || a.origIdx - b.origIdx;
  const byLongest = (a, b) =>
    Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h || a.origIdx - b.origIdx;
  const byWidth = (a, b) => b.w - a.w || b.h - a.h || a.origIdx - b.origIdx;
  const byHeight = (a, b) => b.h - a.h || b.w - a.w || a.origIdx - b.origIdx;

  const sortMap = {
    area: [...parts].sort(byArea),
    longest: [...parts].sort(byLongest),
    width: [...parts].sort(byWidth),
    height: [...parts].sort(byHeight),
  };

  // Build ordered candidate list (baseline candidates ALWAYS first so they are preserved)
  const candidateSpecs = [];

  // 1. Preserved baseline candidates (area & longest-edge, max-area split, best-area-fit)
  for (const sKey of ['area', 'longest']) {
    for (const tf of turnedModes) {
      candidateSpecs.push({
        kind: 'free-rect',
        ordered: sortMap[sKey],
        opts: {
          splitOrder: 'max-area',
          fitRule: 'best-area',
          turnedFirst: tf,
          strategyId: `baseline_${sKey}_${tf ? 'rot' : 'norm'}`,
          strategyLabel: `Baseline Guillotine (${sKey})`,
        },
      });
    }
  }

  // 2. Small-Shop Crosscut-First Shelf Strategies (high priority for small shops)
  for (const rowSort of ['equal-height-fill', 'height-desc', 'height-asc', 'area-desc']) {
    for (const subPanelVariant of ['subpanel-rip-short-first', 'standard']) {
      for (const tf of turnedModes) {
        candidateSpecs.push({
          kind: 'shelf-crosscut',
          opts: {
            rowSort,
            subPanelVariant,
            turnedFirst: tf,
            strategyId: `shelf_cc_${rowSort}_${subPanelVariant === 'standard' ? 'std' : 'subrip'}_${tf ? 'rot' : 'norm'}`,
            strategyLabel: `Crosscut-First Rows (${rowSort})`,
          },
        });
      }
    }
  }

  // 3. Rip-First Column Strip Strategies
  for (const sortMode of ['height-desc', 'width-desc', 'area-desc']) {
    for (const tf of turnedModes) {
      candidateSpecs.push({
        kind: 'strip-rip',
        opts: {
          sortMode,
          turnedFirst: tf,
          strategyId: `strip_rip_${sortMode}_${tf ? 'rot' : 'norm'}`,
          strategyLabel: `Rip-First Strips (${sortMode})`,
        },
      });
    }
  }

  // 4. Enhanced Guillotine Free-Rect Strategies (rip-first, crosscut-first, short-axis, width/height sort)
  const enhancedFreeRects = [
    ['height', 'rip-first', 'best-area'],
    ['width', 'rip-first', 'best-area'],
    ['area', 'rip-first', 'best-area'],
    ['longest', 'rip-first', 'best-area'],
    ['height', 'crosscut-first', 'best-area'],
    ['width', 'crosscut-first', 'best-area'],
    ['area', 'crosscut-first', 'best-area'],
    ['longest', 'crosscut-first', 'best-area'],
    ['height', 'rip-first', 'best-short-side'],
    ['area', 'crosscut-first', 'best-short-side'],
    ['width', 'short-axis', 'best-width'],
    ['height', 'short-axis', 'best-height'],
  ];

  for (const [sKey, splitOrder, fitRule] of enhancedFreeRects) {
    for (const tf of turnedModes) {
      candidateSpecs.push({
        kind: 'free-rect',
        ordered: sortMap[sKey],
        opts: {
          splitOrder,
          fitRule,
          turnedFirst: tf,
          strategyId: `guillotine_${sKey}_${splitOrder}_${fitRule}_${tf ? 'rot' : 'norm'}`,
          strategyLabel: `Guillotine ${splitOrder} (${sKey}, ${fitRule})`,
        },
      });
    }
  }

  const spec = { W, H, trim, kerf, limit, parts };
  const budget = { ops: 0 };
  const verifiedCandidates = [];
  let candidatesEvaluated = 0;
  let searchComplete = true;

  for (const cs of candidateSpecs) {
    if (candidatesEvaluated >= MAX_CANDIDATES || budget.ops >= MAX_OPERATIONS) {
      searchComplete = false;
      break;
    }
    candidatesEvaluated++;

    let rawPlan;
    if (cs.kind === 'free-rect') {
      rawPlan = runGuillotineFreeRect(cs.ordered, spec, cs.opts, budget);
    } else if (cs.kind === 'strip-rip') {
      rawPlan = runRipFirstStrips(parts, spec, cs.opts, budget);
    } else if (cs.kind === 'shelf-crosscut') {
      rawPlan = runCrosscutFirstShelves(parts, spec, cs.opts, budget);
    }

    const verified = verifyAndMeasurePlan(rawPlan, spec);
    if (verified.valid) {
      verifiedCandidates.push(verified);
    }
  }

  if (!verifiedCandidates.length) {
    throw new Error('No valid guillotine layout could be generated for these inputs.');
  }

  const modeWinners = {};
  for (const mId of ['best_yield', 'small_shop', 'fewest_cuts']) {
    const sorted = [...verifiedCandidates].sort((a, b) => comparePlansForMode(a, b, mId));
    modeWinners[mId] = sorted[0];
  }

  // Build comparison cards (distinct feasible layouts across modes, noting shared winners)
  const comparisons = [];
  const seenSigs = new Map();
  const modeOrder = ['best_yield', 'small_shop', 'fewest_cuts'];

  for (const mId of modeOrder) {
    const winner = modeWinners[mId];
    const sig = layoutSignature(winner);
    if (seenSigs.has(sig)) {
      seenSigs.get(sig).recommendedFor.push(mId);
    } else {
      const card = {
        modeId: mId,
        label: MODES[mId].label,
        recommendedFor: [mId],
        plan: winner,
        tradeoffSummary: buildTradeoffSummary(winner, mId, modeWinners),
      };
      seenSigs.set(sig, card);
      comparisons.push(card);
    }
  }

  // If fewer than 2 distinct layouts appeared across modes, try to surface a distinct alternative
  // (e.g., an alternate rip-first or crosscut-first candidate with same placedCount & sheetsUsed)
  if (comparisons.length === 1) {
    const primary = comparisons[0].plan;
    const alt = verifiedCandidates.find(
      (c) =>
        c.metrics.unplacedCount === primary.metrics.unplacedCount &&
        c.metrics.sheetsUsed === primary.metrics.sheetsUsed &&
        layoutSignature(c) !== layoutSignature(primary)
    );
    if (alt) {
      comparisons.push({
        modeId: 'alternative',
        label: alt.strategyFamily === 'crosscut-first' ? 'Alternative (Crosscut-First)' : 'Alternative (Rip-First)',
        recommendedFor: [],
        plan: alt,
        tradeoffSummary: buildTradeoffSummary(alt, 'alternative', modeWinners),
      });
    }
  }

  const activeMode = MODES[mode] ? mode : 'best_yield';
  const activePlan = modeWinners[activeMode];

  return {
    activeMode,
    activePlan,
    modeWinners,
    comparisons,
    searchMeta: {
      candidatesEvaluated,
      candidatesValid: verifiedCandidates.length,
      operationsCount: budget.ops,
      searchComplete,
      maxCandidates: MAX_CANDIDATES,
      maxOperations: MAX_OPERATIONS,
    },
  };
}
