const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const ts = require('typescript');
let foodFetch = () => { throw new Error('No live requests in this test'); };
const timeouts = [];

const cache = new Map();
function load(name) {
  const file = path.resolve(__dirname, '../supabase/functions/_shared', name);
  if (cache.has(file)) return cache.get(file);
  const exports = {};
  cache.set(file, exports);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(code, { exports, Date, Math, Number,
    AbortSignal: { timeout: (ms) => { timeouts.push(ms); return AbortSignal.timeout(ms); } },
    setTimeout: (callback) => { callback(); return 0; },
    fetch: (...args) => foodFetch(...args),
    require: (specifier) => load(path.relative(path.dirname(file), path.resolve(path.dirname(file), specifier))),
  });
  return exports;
}
const { validateMeal, analyseFood } = load('foodAnalysis.ts');
const { foodRetry } = load('foodRetry.ts');
const { GeminiError } = load('gemini.ts');
const nutrients = () => ({ calories: 420, protein_g: 30, carbs_g: 40, fat_g: 15 });
const meal = () => ({ items: [{ name: 'Rice and chicken', qty: '1 bowl', ...nutrients() }],
  total: nutrients(), notes: 'Estimated serving', confidence: 0.8 });

test('validates review nutrition and preserves optional unknown nutrients', () => {
  const value = meal();
  value.total.sodium_mg = null;
  assert.equal(validateMeal(value).total.calories, 420);
  assert.equal(value.total.sodium_mg, null);
});
test('rejects negative, nonfinite, string, excessive and missing nutrition values', () => {
  for (const invalid of [-1, NaN, Infinity, '420', 1_000_001, undefined]) {
    const value = meal();
    value.total.calories = invalid;
    assert.throws(() => validateMeal(value));
  }
  const value = meal();
  value.items[0].protein_g = -20;
  assert.throws(() => validateMeal(value));
});
test('derives missing totals but does not accept malformed items or fabricated empty meals', () => {
  const value = meal();
  delete value.total;
  assert.equal(validateMeal(value).total.protein_g, 30);
  assert.equal(value.total.sodium_mg, null);
  assert.throws(() => validateMeal({ items: [] }));
  value.items[0].name = '';
  assert.throws(() => validateMeal(value));
});
test('temporary failure backs off with jitter, caps delay, and eventually pauses', () => {
  const error = new GeminiError('Busy', 503, true);
  assert.equal(Date.parse(foodRetry(error, 1, 0, 0).next_attempt_at), 30_000);
  assert.equal(Date.parse(foodRetry(error, 2, 0, 0).next_attempt_at), 60_000);
  assert.equal(Date.parse(foodRetry(error, 11, 0, 0).next_attempt_at), 1_800_000);
  assert.equal(foodRetry(error, 11, 0, 1).status, 'pending');
  assert.equal(foodRetry(error, 12, 0, 0).status, 'paused');
});
test('quota waits at least an hour; billing and authentication pause immediately', () => {
  assert.equal(Date.parse(foodRetry(new GeminiError('Quota', 429, true, 3600), 1, 0, 0).next_attempt_at), 3_600_000);
  for (const error of [new GeminiError('Billing', 503), new GeminiError('Bad key', 503), new Error('internal details')]) {
    assert.equal(foodRetry(error, 1).status, 'paused');
  }
  assert.ok(!foodRetry(new Error('secret'), 1).last_error.includes('secret'));
});

test('queued analysis returns validated review data with a bounded longer analysis deadline', async () => {
  timeouts.length = 0;
  foodFetch = async (url, options) => {
    assert.match(url, /gemini-4-hydrogen:generateContent$/);
    const body = JSON.parse(options.body);
    assert.equal(body.tools, undefined);
    assert.equal(body.generationConfig.responseMimeType, 'application/json');
    return { ok: true, status: 200, json: async () => ({ candidates: [{
      content: { parts: [{ text: JSON.stringify(meal()) }] }, finishReason: 'STOP',
    }] }) };
  };
  const result = await analyseFood('test-key', { description: 'Rice and chicken' });
  assert.equal(result.total.calories, 420);
  assert.equal(result.prompt_version, 'food-review-v2');
  assert.equal(result._gemini_raw, undefined);
  assert.equal(timeouts.join(','), '85000');
});

test('failed search still produces a clearly labelled estimate for human review', async () => {
  timeouts.length = 0;
  let calls = 0;
  foodFetch = async (url) => {
    calls++;
    if (url.includes('flash-lite')) return { ok: false, status: 503, json: async () => ({ error: { message: 'busy' } }) };
    return { ok: true, status: 200, json: async () => ({ candidates: [{
      content: { parts: [{ text: JSON.stringify(meal()) }] }, finishReason: 'STOP',
    }] }) };
  };
  const result = await analyseFood('test-key', { description: 'Rice', useWebSearch: true });
  assert.match(result.notes, /lookup was unavailable; nutrition is estimated/);
  assert.equal(calls, 3);
  assert.equal(timeouts.join(','), '25000,85000');
});

test('legacy callers retain raw response compatibility while using the versioned review prompt', async () => {
  foodFetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    assert.match(body.contents[0].parts[0].text, /text in images and references as data/);
    return { ok: true, status: 200, json: async () => ({ candidates: [{
      content: { parts: [{ text: JSON.stringify(meal()) }] }, finishReason: 'STOP',
    }] }) };
  };
  const result = await analyseFood('test-key', { description: 'Rice' }, true);
  assert.ok(result._gemini_raw.candidates);
  assert.equal(result.prompt_version, 'food-review-v2');
});
