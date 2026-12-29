import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const SPECIES_PAGES = [
  'georgia/black-walnut/index.html',
  'georgia/cherry/index.html',
  'georgia/cypress/index.html',
  'georgia/hard-maple/index.html',
  'georgia/hickory/index.html',
  'georgia/red-oak/index.html',
  'georgia/southern-yellow-pine/index.html',
  'georgia/white-oak/index.html',
  'georgia/yellow-poplar/index.html',
];

const SUBMISSION_PAGES = [
  'georgia/index.html',
  ...SPECIES_PAGES,
  'calculators/index.html',
  'calculators/project-estimator/index.html',
  'products/index.html',
  'products/plywood/index.html',
  'products/dimensional-lumber/index.html',
];

test('Cutlist Optimizer emits deduplicated non-PII GA4 plan and print events', () => {
  const html = read('calculators/cutlist-optimizer/index.html');
  assert.match(html, /trackCutlistEvent\('cutlist_plan_generated'/);
  assert.match(html, /trackCutlistEvent\('cutlist_print_requested'/);
  assert.match(html, /lastTrackedPlanKey/);
  assert.match(html, /cutlistPrintPending/);
  assert.match(html, /run\(false\)/, 'initial example render must not emit plan generation event');
  assert.match(html, /run\(true\)/, 'user form submit must emit plan generation event');

  // Verify no PII fields are passed into trackCutlistEvent payloads
  const eventCalls = html.match(/trackCutlistEvent\([^;]+\)/g) || [];
  assert.ok(eventCalls.length >= 2, 'expected at least 2 trackCutlistEvent calls');
  for (const call of eventCalls) {
    assert.doesNotMatch(call, /\b(email|phone|contact|name)\b/i, `unexpected PII key in ${call}`);
  }
});

test('Georgia directory print CSS scopes cutlist-only hiding to body.bfi-printing-cutlist', () => {
  const html = read('georgia/index.html');
  assert.doesNotMatch(
    html,
    /@media print\s*\{\s*body\s*>\s*\*:not\(\.print-cutlist-sheet\)/,
    'unscoped cutlist-only print hiding must not hide normal directory printing'
  );
  assert.match(html, /body\.bfi-printing-cutlist\s*>\s*\*:not\(\.print-cutlist-sheet\)/);
  assert.match(html, /body\.bfi-printing-cutlist\s+\.print-cutlist-sheet/);
  assert.match(html, /function printYardReadyCutlist\(\)/);
  assert.match(html, /onclick="printYardReadyCutlist\(\)"/);

  // Preserve all 24 published Georgia supplier cards
  const millCards = html.match(/class="mill-card(?:"|\s)/g) || [];
  assert.equal(millCards.length, 24, 'expected 24 published Georgia supplier listings');
});

test('all 15 supplier submission pages enforce confirmed writes, submission_type separation, and zero company/city in GA4', () => {
  for (const rel of SUBMISSION_PAGES) {
    const html = read(rel);
    assert.match(html, /async function handleSubmission\(event\)/, `${rel}: handleSubmission must be async`);
    assert.match(html, /let submissionInFlight = false;/, `${rel}: missing submissionInFlight guard`);
    assert.match(html, /function normalizeSubmissionType\(type\)/, `${rel}: missing normalizeSubmissionType`);
    assert.match(html, /function trackSubmissionEvent\(eventName, submissionType\)/, `${rel}: missing trackSubmissionEvent(eventName, submissionType)`);
    assert.match(html, /submission_type:\s*normalizeSubmissionType\(submissionType\)/, `${rel}: GA4 payload must include normalized submission_type`);
    assert.match(html, /"new_supplier"/, `${rel}: must support new_supplier submission_type`);
    assert.match(html, /"price_update"/, `${rel}: must support price_update submission_type`);
    assert.match(html, /id="submission-status"/, `${rel}: missing inline #submission-status container`);
    assert.match(html, /id="submit-submission-btn"/, `${rel}: missing #submit-submission-btn`);
    assert.match(html, /id="submission-type"/, `${rel}: missing hidden #submission-type input`);
    assert.match(html, /await supabaseClient\s*\.from\("cutlist_leads"\)\s*\.insert\(/, `${rel}: must await Supabase insert`);
    assert.match(html, /trackSubmissionEvent\("submission_modal_open",\s*submissionType\)/, `${rel}: missing submission_modal_open with submissionType`);
    assert.match(html, /trackSubmissionEvent\("submission_form_attempt",\s*submissionType\)/, `${rel}: missing submission_form_attempt with submissionType`);
    assert.match(html, /trackSubmissionEvent\("submission_form_saved",\s*submissionType\)/, `${rel}: missing submission_form_saved with submissionType`);
    assert.match(html, /trackSubmissionEvent\("submission_form_error",\s*submissionType\)/, `${rel}: missing submission_form_error with submissionType`);
    assert.doesNotMatch(html, /"submission_form_submit"/, `${rel}: legacy pre-write submission_form_submit must be removed`);
    assert.doesNotMatch(html, /\.then\(\(\) => \{\}\)/, `${rel}: fire-and-forget .then(() => {}) must not remain`);

    // Verify company and city are NEVER passed into submission analytics calls
    assert.doesNotMatch(html, /trackMillClick\("submission_/, `${rel}: submission events must not route through trackMillClick(event, company, city)`);
    assert.doesNotMatch(html, /trackSubmissionEvent\([^)]*\b(company|city)\b/, `${rel}: company/city must not be passed to trackSubmissionEvent`);

    // Verify all inline non-module scripts parse cleanly
    for (const m of html.matchAll(/<script(?:\s([^>]*))?>([\s\S]*?)<\/script>/g)) {
      const attrs = m[1] || '';
      const code = m[2] || '';
      if (!code.trim() || /application\/ld\+json/i.test(attrs) || /\btype=["']module["']/i.test(attrs)) continue;
      assert.doesNotThrow(() => new Function(code), `${rel}: inline script syntax error`);
    }
  }
});

test('all 9 Georgia species pages route List Your Business to new_supplier and Submit Updated Prices to price_update', () => {
  for (const rel of SPECIES_PAGES) {
    const html = read(rel);
    const listBizButtons = html.match(/onclick="openSubmissionModal\('new_supplier'\)"[^>]*>List Your Business &mdash; Free<\/button>/g) || [];
    assert.equal(listBizButtons.length, 2, `${rel}: expected 2 List Your Business — Free buttons wired to new_supplier`);

    const priceButtons = html.match(/onclick="openSubmissionModal\('price_update'\)"/g) || [];
    assert.ok(priceButtons.length >= 3, `${rel}: expected >=3 price update triggers wired to price_update`);

    assert.doesNotMatch(html, /onclick="openSubmissionModal\(\)"/, `${rel}: bare openSubmissionModal() must not remain`);
    assert.doesNotMatch(
      html,
      /<a[^>]+href="\/georgia\/#supplier-participation"[^>]*>List Your Business &mdash; Free<\/a>/,
      `${rel}: List Your Business — Free must open new_supplier modal on-page`
    );
    assert.match(html, /const PAGE_SPECIES_LABEL = /, `${rel}: missing PAGE_SPECIES_LABEL for species attribution`);
    assert.match(html, /species:\s*PAGE_SPECIES_LABEL/, `${rel}: GA4 submission payload must include species attribution`);
    assert.match(html, /\[NEW SUPPLIER SUBMISSION \| \$\{PAGE_SPECIES_LABEL\}\]/, `${rel}: Supabase summary must preserve new_supplier + species attribution`);
  }
});
