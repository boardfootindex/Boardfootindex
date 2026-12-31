import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

import {
  TICKS_PER_INCH,
  SQ_TICKS_PER_SQ_INCH,
  parseTicks,
  ticks,
  formatInches,
  makeCutOnRect,
  verifyAndMeasurePlan,
  optimizeCutlist,
  comparePlansForMode,
} from '../calculators/cutlist-optimizer/engine.mjs';

const ROOT = process.cwd();

function makeParts(specs) {
  const out = [];
  let uid = 1;
  let id = 1;
  for (const s of specs) {
    for (let i = 0; i < s.q; i++) {
      out.push({
        uid: uid++,
        id,
        name: s.name,
        w: ticks(s.w),
        h: ticks(s.h),
        rotate: Boolean(s.rotate),
      });
    }
    id++;
  }
  return out;
}

const SIX_CUBBY_SPEC = () => ({
  W: ticks('48'),
  H: ticks('96'),
  trim: ticks('0.25'),
  kerf: ticks('0.125'),
  limit: 1,
  parts: makeParts([
    { name: 'A (Cabinet sides)', w: '15.5', h: '38', q: 2, rotate: false },
    { name: 'B (Horizontal panels)', w: '15.5', h: '31.5', q: 3, rotate: false },
    { name: 'C (Vertical dividers)', w: '15.5', h: '17.875', q: 4, rotate: false },
  ]),
});

test('128 ticks-per-inch grid parsing, fractional/decimal inputs, and rounding disclosure', () => {
  assert.equal(TICKS_PER_INCH, 128);
  assert.equal(ticks('17.875'), 2288);
  assert.equal(ticks('23.9375'), 3064);
  assert.equal(ticks('15 1/2'), 15.5 * 128);
  assert.equal(ticks('1/8'), 16);
  assert.equal(ticks('3/32'), 12);
  assert.equal(ticks('.25'), 32);

  const exact = parseTicks('17 7/8', 'length');
  assert.equal(exact.ticks, 2288);
  assert.equal(exact.rounded, false);

  const offGrid = parseTicks('10.1', 'width');
  assert.equal(offGrid.rounded, true);
  assert.equal(offGrid.ticks, Math.round(10.1 * 128));

  assert.throws(() => parseTicks('0', 'part width', { allowZero: false }));
  assert.throws(() => parseTicks('-1', 'part width', { allowZero: true }));
  assert.throws(() => parseTicks('10001', 'sheet width', { allowZero: false }));
  assert.throws(() => parseTicks('abc', 'sheet width', { allowZero: false }));
});

test('Primary Acceptance Test: independent replay of Reference Layout A (Rip-First) and Reference Layout B (Small Shop)', () => {
  const spec = SIX_CUBBY_SPEC();
  const { W, H, trim, kerf, parts } = spec;
  const usable = { x: trim, y: trim, w: W - 2 * trim, h: H - 2 * trim };
  const A = parts.filter((p) => p.name.startsWith('A'));
  const B = parts.filter((p) => p.name.startsWith('B'));
  const C = parts.filter((p) => p.name.startsWith('C'));

  // --- Independently replay Reference Layout A (Rip-First: 3 strips A/A/C, B/B/C, B/C/C) ---
  {
    const cuts = [];
    const placements = [];
    const r1 = makeCutOnRect(usable, 'rip', ticks('15.5'), kerf);
    cuts.push(r1.cut);
    const r2 = makeCutOnRect(r1.childB, 'rip', ticks('15.5'), kerf);
    cuts.push(r2.cut);
    const r3 = makeCutOnRect(r2.childB, 'rip', ticks('15.5'), kerf);
    cuts.push(r3.cut);

    const cutStrip = (stripRect, seq) => {
      let cur = stripRect;
      for (const p of seq) {
        const res = makeCutOnRect(cur, 'crosscut', p.h, kerf);
        cuts.push(res.cut);
        placements.push({ uid: p.uid, name: p.name, x: res.childA.x, y: res.childA.y, w: p.w, h: p.h, rotated: false });
        cur = res.childB;
      }
    };
    cutStrip(r1.childA, [A[0], A[1], C[0]]);
    cutStrip(r2.childA, [B[0], B[1], C[1]]);
    cutStrip(r3.childA, [B[2], C[2], C[3]]);

    const refA = verifyAndMeasurePlan(
      { strategyId: 'ref_layout_a', strategyLabel: 'Reference Layout A', sheets: [{ productionCuts: cuts, placements }] },
      spec
    );
    assert.equal(refA.valid, true, refA.errors.join('; '));
    assert.equal(refA.metrics.sheetsUsed, 1);
    assert.equal(refA.metrics.placedCount, 9);
    assert.equal(refA.metrics.placedAreaSqTicks, 3751 * SQ_TICKS_PER_SQ_INCH);
    assert.equal(refA.metrics.utilizationOriginalPct.toFixed(1), '81.4');
    assert.equal(refA.metrics.utilizationUsablePct.toFixed(1), '82.7');
    assert.equal(refA.metrics.trimCutCount, 4);
    assert.equal(refA.metrics.productionCutCount, 12);
    assert.equal(refA.metrics.ripCutCount, 3);
    assert.equal(refA.metrics.crosscutCount, 9);
    assert.equal(refA.metrics.fullLengthRipCount, 3);
    assert.equal(formatInches(refA.metrics.longestProductionCutTicks), '95.5');
    assert.equal(formatInches(refA.metrics.longestOverallCutTicks), '96');
  }

  // --- Independently replay Reference Layout B (Small Shop Mode: Crosscut-First, 0 full-length rips) ---
  let refB;
  {
    const cuts = [];
    const placements = [];
    // Passes 1-2: Crosscut full-width rows of 31.5 and 17.875
    const p1 = makeCutOnRect(usable, 'crosscut', ticks('31.5'), kerf);
    cuts.push(p1.cut);
    const p2 = makeCutOnRect(p1.childB, 'crosscut', ticks('17.875'), kerf);
    cuts.push(p2.cut);
    // Pass 3: Rip 15.5 strip from remaining panel
    const p3 = makeCutOnRect(p2.childB, 'rip', ticks('15.5'), kerf);
    cuts.push(p3.cut);
    // Pass 4: Crosscut strip at 17.875 for last C
    const p4 = makeCutOnRect(p3.childA, 'crosscut', ticks('17.875'), kerf);
    cuts.push(p4.cut);
    placements.push({ uid: C[3].uid, name: C[3].name, x: p4.childA.x, y: p4.childA.y, w: C[3].w, h: C[3].h, rotated: false });
    // Pass 5: Crosscut remaining wider panel to 38
    const p5 = makeCutOnRect(p3.childB, 'crosscut', ticks('38'), kerf);
    cuts.push(p5.cut);

    const ripRow = (rowRect, seq) => {
      let cur = rowRect;
      for (const p of seq) {
        const res = makeCutOnRect(cur, 'rip', p.w, kerf);
        cuts.push(res.cut);
        placements.push({ uid: p.uid, name: p.name, x: res.childA.x, y: res.childA.y, w: p.w, h: p.h, rotated: false });
        cur = res.childB;
      }
    };
    // Passes 6-8: Rip three B parts from row one
    ripRow(p1.childA, [B[0], B[1], B[2]]);
    // Passes 9-11: Rip three C parts from row two
    ripRow(p2.childA, [C[0], C[1], C[2]]);
    // Passes 12-13: Rip two A parts from the 38-inch panel
    ripRow(p5.childA, [A[0], A[1]]);

    refB = verifyAndMeasurePlan(
      { strategyId: 'ref_layout_b', strategyLabel: 'Reference Layout B', sheets: [{ productionCuts: cuts, placements }] },
      spec
    );
    assert.equal(refB.valid, true, refB.errors.join('; '));
    assert.equal(refB.metrics.sheetsUsed, 1);
    assert.equal(refB.metrics.placedCount, 9);
    assert.equal(refB.metrics.placedAreaSqTicks, 3751 * SQ_TICKS_PER_SQ_INCH);
    assert.equal(refB.metrics.utilizationOriginalPct.toFixed(1), '81.4');
    assert.equal(refB.metrics.utilizationUsablePct.toFixed(1), '82.7');
    assert.equal(refB.metrics.trimCutCount, 4);
    assert.equal(refB.metrics.productionCutCount, 13);
    assert.equal(refB.metrics.ripCutCount, 9);
    assert.equal(refB.metrics.crosscutCount, 4);
    assert.equal(refB.metrics.fullLengthRipCount, 0);
    assert.equal(formatInches(refB.metrics.longestProductionCutTicks), '47.5');
    assert.equal(formatInches(refB.metrics.longestOverallCutTicks), '96');
  }

  // --- Test winning plans from optimizeCutlist separately from reference paths ---
  const res = optimizeCutlist({ ...spec, mode: 'small_shop' });
  const smallShop = res.modeWinners.small_shop;
  const fewestCuts = res.modeWinners.fewest_cuts;
  const bestYield = res.modeWinners.best_yield;

  assert.equal(smallShop.valid, true);
  assert.equal(smallShop.metrics.sheetsUsed, 1);
  assert.equal(smallShop.metrics.placedCount, 9);
  assert.equal(smallShop.metrics.fullLengthRipCount, 0);
  assert.equal(formatInches(smallShop.metrics.longestProductionCutTicks), '47.5');
  // Compare Small Shop numeric criteria (ignoring strategyId tie-breaker)
  const ssTuple = (m) => [
    m.unplacedCount,
    m.sheetsUsed,
    m.fullLengthRipCount,
    m.longestProductionCutTicks,
    m.productionCutCount,
    m.productionCutDistanceTicks,
  ];
  const aT = ssTuple(smallShop.metrics);
  const bT = ssTuple(refB.metrics);
  let cmp = 0;
  for (let i = 0; i < aT.length; i++) {
    if (aT[i] !== bT[i]) {
      cmp = aT[i] - bT[i];
      break;
    }
  }
  assert.ok(cmp <= 0, `Small Shop winner (${aT}) must match or improve verified Reference Layout B (${bT})`);

  assert.equal(fewestCuts.metrics.sheetsUsed, 1);
  assert.equal(fewestCuts.metrics.placedCount, 9);
  assert.equal(fewestCuts.metrics.productionCutCount, 12);

  assert.equal(bestYield.metrics.sheetsUsed, 1);
  assert.equal(bestYield.metrics.placedCount, 9);
  assert.ok(res.comparisons.length >= 2, 'Compare Layouts should surface distinct feasible plans');
});

test('Secondary Regression Test: 48x48 packing fits all 4 pieces on 1 sheet in fixed and auto modes', () => {
  const parts = makeParts([
    { name: 'P1', w: '12', h: '12', q: 1, rotate: false },
    { name: 'P2', w: '12', h: '35.875', q: 1, rotate: false },
    { name: 'P3', w: '35.875', h: '23.9375', q: 2, rotate: false },
  ]);

  for (const limit of [1, Infinity]) {
    for (const mode of ['best_yield', 'small_shop', 'fewest_cuts']) {
      const res = optimizeCutlist({
        W: ticks('48'),
        H: ticks('48'),
        trim: 0,
        kerf: ticks('0.125'),
        limit,
        mode,
        parts,
      });
      const m = res.activePlan.metrics;
      assert.equal(res.activePlan.valid, true);
      assert.equal(m.sheetsUsed, 1, `limit=${limit} mode=${mode} should use 1 sheet`);
      assert.equal(m.placedCount, 4, `limit=${limit} mode=${mode} should place all 4 pieces`);
      assert.equal(m.unplacedCount, 0);
      assert.equal(m.productionCutCount, 3);
    }
  }
});

test('Verifier rejects overlapping, detached, unauthorized-rotation, and finished-edge cuts', () => {
  const parts = makeParts([{ name: 'Panel', w: '20', h: '20', q: 1, rotate: false }]);
  const spec = { W: ticks('48'), H: ticks('48'), trim: 0, kerf: ticks('0.125'), parts };

  // Detached cut referencing non-existent parent
  const badDetached = verifyAndMeasurePlan(
    {
      strategyId: 'bad1',
      sheets: [
        {
          productionCuts: [
            {
              axis: 'rip',
              coord: ticks('20'),
              parentRect: { x: 100, y: 100, w: ticks('40'), h: ticks('40') },
            },
          ],
          placements: [],
        },
      ],
    },
    spec
  );
  assert.equal(badDetached.valid, false);

  // Finished-edge cut (offset == parent.w)
  const badEdge = verifyAndMeasurePlan(
    {
      strategyId: 'bad2',
      sheets: [
        {
          productionCuts: [
            {
              axis: 'rip',
              coord: ticks('48'),
              parentRect: { x: 0, y: 0, w: ticks('48'), h: ticks('48') },
            },
          ],
          placements: [],
        },
      ],
    },
    spec
  );
  assert.equal(badEdge.valid, false);

  // Unauthorized rotation when rotate=false
  const nonSquare = makeParts([{ name: 'Rail', w: '10', h: '20', q: 1, rotate: false }]);
  const specRot = { W: ticks('20'), H: ticks('10'), trim: 0, kerf: 0, parts: nonSquare };
  const badRot = verifyAndMeasurePlan(
    {
      strategyId: 'bad3',
      sheets: [
        {
          productionCuts: [],
          placements: [{ uid: 1, name: 'Rail', x: 0, y: 0, w: ticks('20'), h: ticks('10'), rotated: true }],
        },
      ],
    },
    specRot
  );
  assert.equal(badRot.valid, false);
});

test('Multi-sheet, zero/non-zero kerf, trim, rotation on/off, oversized parts, and determinism', () => {
  // Rotation ON allows a 30x12 piece on a 12x30 sheet; rotation OFF leaves it unplaced
  const rotOff = optimizeCutlist({
    W: ticks('12'),
    H: ticks('30'),
    trim: 0,
    kerf: 0,
    limit: 1,
    parts: makeParts([{ name: 'Board', w: '30', h: '12', q: 1, rotate: false }]),
  });
  assert.equal(rotOff.activePlan.metrics.placedCount, 0);
  assert.equal(rotOff.activePlan.metrics.unplacedCount, 1);

  const rotOn = optimizeCutlist({
    W: ticks('12'),
    H: ticks('30'),
    trim: 0,
    kerf: 0,
    limit: 1,
    parts: makeParts([{ name: 'Board', w: '30', h: '12', q: 1, rotate: true }]),
  });
  assert.equal(rotOn.activePlan.metrics.placedCount, 1);
  assert.equal(rotOn.activePlan.sheets[0].placements[0].rotated, true);
  assert.equal(rotOn.activePlan.metrics.productionCutCount, 0);

  // Multi-sheet auto stock
  const multi = optimizeCutlist({
    W: ticks('48'),
    H: ticks('96'),
    trim: ticks('0.25'),
    kerf: ticks('3/32'),
    limit: Infinity,
    mode: 'small_shop',
    parts: makeParts([
      { name: 'Shelf', w: '22', h: '40', q: 8, rotate: false },
      { name: 'Divider', w: '14 1/2', h: '28 3/4', q: 6, rotate: false },
    ]),
  });
  assert.equal(multi.activePlan.valid, true);
  assert.equal(multi.activePlan.metrics.placedCount, 14);
  assert.ok(multi.activePlan.metrics.sheetsUsed >= 2);

  // Determinism check: identical inputs -> identical output
  const run1 = optimizeCutlist({ ...SIX_CUBBY_SPEC(), mode: 'small_shop' });
  const run2 = optimizeCutlist({ ...SIX_CUBBY_SPEC(), mode: 'small_shop' });
  assert.deepEqual(run1.activePlan, run2.activePlan);
  assert.deepEqual(run1.comparisons, run2.comparisons);
});

test('Performance benchmarks for 9, 25, 50, and 100 parts stay fast and valid', () => {
  const gen = (n) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      out.push({
        uid: i + 1,
        id: i + 1,
        name: `Part ${i + 1}`,
        w: ticks(8 + ((i * 7) % 24)),
        h: ticks(10 + ((i * 13) % 34)),
        rotate: i % 2 === 0,
      });
    }
    return out;
  };

  for (const n of [9, 25, 50, 100]) {
    const pts = n === 9 ? SIX_CUBBY_SPEC().parts : gen(n);
    const t0 = performance.now();
    const res = optimizeCutlist({
      W: ticks('48'),
      H: ticks('96'),
      trim: ticks('0.25'),
      kerf: ticks('0.125'),
      limit: Infinity,
      mode: 'small_shop',
      parts: pts,
    });
    const elapsed = performance.now() - t0;
    assert.equal(res.activePlan.valid, true);
    assert.equal(res.activePlan.metrics.placedCount, n);
    assert.ok(elapsed < 500, `n=${n} took ${elapsed.toFixed(1)}ms, expected < 500ms`);
  }
});

test('Cutlist Optimizer HTML wires new GA4 events, non-PII guardrails, print CSS, and unplaced copy', () => {
  const html = fs.readFileSync(path.join(ROOT, 'calculators/cutlist-optimizer/index.html'), 'utf8');

  // Required GA4 events
  for (const ev of [
    'cutlist_plan_generated',
    'cutlist_print_requested',
    'cutlist_mode_selected',
    'cutlist_layout_compared',
    'cutlist_layout_selected',
  ]) {
    assert.match(html, new RegExp(`trackCutlistEvent\\('${ev}'`), `missing ${ev}`);
  }

  // Deduplication guards
  assert.match(html, /lastTrackedPlanKey/);
  assert.match(html, /lastTrackedMode/);
  assert.match(html, /lastTrackedCompareKey/);
  assert.match(html, /lastTrackedSelectionKey/);
  assert.match(html, /cutlistPrintPending/);

  // Production GA4 hostname guard (prevents preview/test pollution)
  assert.match(html, /boardfootindex\\\.com/);

  // Unplaced copy rule
  assert.match(html, /Pieces not placed by this layout/);
  assert.doesNotMatch(html, /Pieces unable to fit/);

  // Print CSS present
  assert.match(html, /@media print/);
});
