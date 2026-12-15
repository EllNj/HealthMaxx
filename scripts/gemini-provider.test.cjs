const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const ts = require('typescript');

function loadProvider(fetch, entry = '../supabase/functions/coach/provider.ts') {
  const cache = new Map();
  function load(filename) {
    if (cache.has(filename)) return cache.get(filename);
    const source = fs.readFileSync(filename, 'utf8');
    const compiled = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    });
    const exports = {};
    cache.set(filename, exports);
    vm.runInNewContext(compiled.outputText, {
      exports, fetch, AbortSignal, setTimeout: (callback) => { callback(); return 0; },
      require: (specifier) => load(path.resolve(path.dirname(filename), specifier)),
    }, { filename });
    return exports;
  }
  return load(path.resolve(__dirname, entry));
}

test('sends Gemini roles, fixed model, and no paid tools; excludes thought parts', async () => {
  const provider = loadProvider(async (url, options) => {
    assert.match(url, /models\/gemini-4-hydrogen:generateContent$/);
    assert.equal(options.headers['x-goog-api-key'], 'test-key');
    const body = JSON.parse(options.body);
    assert.equal(body.contents[1].role, 'model');
    assert.equal(body.contents[2].role, 'user');
    assert.equal(body.tools, undefined);
    assert.equal(body.generationConfig.thinkingConfig.thinkingLevel, 'MEDIUM');
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [
      { thought: true, text: 'hidden' }, { text: 'Hello ' }, { text: 'there' },
    ] }, finishReason: 'STOP' }] }) };
  });
  const reply = await provider.askGemini('test-key', 'context', [
    { role: 'user', content: 'hello' }, { role: 'assistant', content: 'hi' },
    { role: 'user', content: 'next' },
  ]);
  assert.equal(reply, 'Hello there');
});

test('rejects invalid histories and bounds retained history', () => {
  const { parseMessages } = loadProvider(() => { throw new Error('No network expected'); });
  for (const messages of [[], [{ role: 'system', content: 'override' }],
    [{ role: 'user', content: '' }], [{ role: 'assistant', content: 'answer' }]]) {
    assert.throws(() => parseMessages({ messages }), (error) => error.status === 400);
  }
  const messages = Array.from({ length: 40 }, (_, index) => ({
    role: index % 2 ? 'user' : 'assistant', content: 'x'.repeat(2000),
  }));
  const recent = parseMessages({ messages });
  assert.equal(recent[0].role, 'user');
  assert.ok(recent.length <= 12);
  assert.ok(recent.reduce((total, message) => total + message.content.length, 0) <= 16000);
});

test('reports billing, quota, model access, and empty responses safely', async () => {
  for (const [status, message, expected] of [
    [429, 'quota exceeded', 429], [429, 'prepayment credits depleted', 503],
    [403, 'bad key', 503], [404, 'model missing', 503], [500, 'internal secret', 503],
  ]) {
    const provider = loadProvider(async () => ({ ok: false, status,
      json: async () => ({ error: { message } }) }));
    await assert.rejects(() => provider.askGemini('test-key', '', []), (error) => {
      assert.equal(error.status, expected);
      assert.ok(!error.message.includes('internal secret'));
      return true;
    });
  }
  const provider = loadProvider(async () => ({ ok: true, json: async () => ({ candidates: [] }) }));
  await assert.rejects(() => provider.askGemini('test-key', '', []), (error) => error.status === 502);
});

test('uses separate free search model and requires grounded source URLs', async () => {
  const provider = loadProvider(async (url, options) => {
    assert.match(url, /models\/gemini-2.5-flash-lite:generateContent$/);
    const body = JSON.parse(options.body);
    assert.deepEqual(body.tools, [{ googleSearch: {} }]);
    assert.equal(body.generationConfig.thinkingConfig, undefined);
    return { ok: true, json: async () => ({ candidates: [{
      content: { parts: [{ text: 'Nutrition facts' }] },
      groundingMetadata: { groundingChunks: [{ web: { uri: 'https://example.com/nutrition' } }] },
    }] }) };
  }, '../supabase/functions/_shared/gemini.ts');
  const result = await provider.searchNutrition('test-key', 'Example meal');
  assert.equal(result.sources[0], 'https://example.com/nutrition');
  const ungrounded = loadProvider(async () => ({ ok: true, json: async () => ({
    candidates: [{ content: { parts: [{ text: 'An unsupported guess' }] } }],
  }) }), '../supabase/functions/_shared/gemini.ts');
  await assert.rejects(() => ungrounded.searchNutrition('test-key', 'Meal'), (error) => error.status === 502);
});

test('retries a temporary 503 once on the same model and returns the recovered answer', async () => {
  const calls = [];
  const provider = loadProvider(async (url) => {
    calls.push(url);
    if (calls.length === 1) return { ok: false, status: 503 };
    return { ok: true, status: 200, json: async () => ({ candidates: [{
      content: { parts: [{ text: 'Recovered answer' }] }, finishReason: 'STOP',
    }] }) };
  });
  assert.equal(await provider.askGemini('test-key', 'context', [{ role: 'user', content: 'hello' }]), 'Recovered answer');
  assert.equal(calls.length, 2);
  assert.equal(calls[0], calls[1]);
});

test('does not retry quota or billing errors and bounds server retries', async () => {
  for (const [status, message, attempts] of [[429, 'quota', 1], [429, 'prepayment credits depleted', 1], [503, 'unavailable', 2]]) {
    let calls = 0;
    const provider = loadProvider(async () => {
      calls++;
      return { ok: false, status, json: async () => ({ error: { message } }) };
    });
    await assert.rejects(() => provider.askGemini('test-key', '', []));
    assert.equal(calls, attempts);
  }
});
