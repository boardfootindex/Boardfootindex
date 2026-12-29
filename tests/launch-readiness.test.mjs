import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const SUBMISSION_PAGES = [
  'georgia/index.html',
  'georgia/black-walnut/index.html',
  'georgia/cherry/index.html',
  'georgia/cypress/index.html',
  'georgia/hard-maple/index.html',
  'georgia/hickory/index.html',
  'georgia/red-oak/index.html',
  'georgia/southern-yellow-pine/index.html',
  'georgia/white-oak/index.html',
  'georgia/yellow-poplar/index.html',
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

test('all 15 supplier submission pages enforce confirmed writes, duplicate guard, and standardized GA4 events', () => {
  for (const rel of SUBMISSION_PAGES) {
    const html = read(rel);
    assert.match(html, /async function handleSubmission\(event\)/, `${rel}: handleSubmission must be async`);
    assert.match(html, /let submissionInFlight = false;/, `${rel}: missing submissionInFlight guard`);
    assert.match(html, /id="submission-status"/, `${rel}: missing inline #submission-status container`);
    assert.match(html, /id="submit-submission-btn"/, `${rel}: missing #submit-submission-btn`);
    assert.match(html, /await supabaseClient\s*\.from\("cutlist_leads"\)\s*\.insert\(/, `${rel}: must await Supabase insert`);
    assert.match(html, /"submission_form_attempt"/, `${rel}: missing submission_form_attempt GA4 event`);
    assert.match(html, /"submission_form_saved"/, `${rel}: missing submission_form_saved GA4 event`);
    assert.match(html, /"submission_form_error"/, `${rel}: missing submission_form_error GA4 event`);
    assert.doesNotMatch(html, /"submission_form_submit"/, `${rel}: legacy pre-write submission_form_submit must be removed`);
    assert.doesNotMatch(html, /\.then\(\(\) => \{\}\)/, `${rel}: fire-and-forget .then(() => {}) must not remain`);
  }
});
