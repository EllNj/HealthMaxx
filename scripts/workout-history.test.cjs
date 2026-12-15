const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const ts = require('typescript');

function loadHook(filename, rows, failFrom) {
  const requests = [];
  const supabase = { from: () => {
    const query = { orders: [], filters: [] };
    for (const method of ['select', 'abortSignal', 'returns']) query[method] = () => query;
    query.eq = (...args) => { query.filters.push(args); return query; };
    query.not = () => query;
    query.order = (column) => { query.orders.push(column); return query; };
    query.range = (from, to) => { query.from = from; query.to = to; return query; };
    query.then = (resolve, reject) => {
      requests.push(query);
      return Promise.resolve({ data: rows.slice(query.from, query.to + 1),
        error: query.from === failFrom ? new Error('Network failure') : null }).then(resolve, reject);
    };
    return query;
  } };
  function load(file) {
    const exports = {};
    const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    vm.runInNewContext(source, { exports, require: (specifier) => {
      if (specifier === '@tanstack/react-query') return { useQuery: (options) => options };
      if (specifier === '@/src/lib/supabase') return { supabase };
      if (specifier === '@/src/lib/fetchAllPages') return load(path.resolve(__dirname, '../src/lib/fetchAllPages.ts'));
      throw new Error(`Unexpected runtime import: ${specifier}`);
    } }, { filename: file });
    return exports;
  }
  return { hook: load(path.resolve(__dirname, filename)), requests };
}

test('Progress retains all 69 exercises from 3420 sets, including bench beyond first page', async () => {
  const rows = Array.from({ length: 3420 }, (_, i) => {
    const id = String(Math.floor(i / 50)).padStart(3, '0');
    return { exercise: { id, name: id === '068' ? 'Bench Press (Barbell)' : `Exercise ${id}` } };
  });
  const { hook, requests } = loadHook('../src/features/workouts/useExercises.ts', rows);
  const exercises = await hook.useLoggedExercises('test-user').queryFn({ signal: new AbortController().signal });
  assert.equal(exercises.length, 69);
  assert.equal(exercises.reduce((sum, exercise) => sum + exercise.set_count, 0), 3420);
  assert.equal(exercises.find((exercise) => exercise.name === 'Bench Press (Barbell)').set_count, 20);
  assert.equal(requests.length, 7);
  for (const query of requests) {
    assert.ok(query.orders.includes('id'));
    assert.ok(query.filters.some(([column, value]) => column === 'session.user_id' && value === 'test-user'));
  }
});

test('chart and PRs include an exercise record beyond 1000 sets', async () => {
  const rows = Array.from({ length: 1101 }, (_, i) => ({
    weight_kg: i === 1100 ? 150 : 50, reps: 5, is_warmup: false,
    completed_at: '2026-12-15T10:00:00Z',
    session: { user_id: 'test-user', started_at: '2026-12-15T09:00:00Z', ended_at: '2026-12-15T11:00:00Z' },
  }));
  const { hook } = loadHook('../src/features/workouts/useExerciseProgress.ts', rows);
  const result = await hook.useExerciseProgress('bench', 'test-user').queryFn({ signal: new AbortController().signal });
  assert.equal(result.pr.maxWeightKg, 150);
  assert.equal(result.points[0].setCount, 1101);
});

test('a failed later page rejects instead of returning an incomplete exercise list', async () => {
  const rows = Array.from({ length: 1000 }, () => ({ exercise: { id: 'bench', name: 'Bench' } }));
  const { hook } = loadHook('../src/features/workouts/useExercises.ts', rows, 500);
  await assert.rejects(() => hook.useLoggedExercises('test-user').queryFn({ signal: new AbortController().signal }), /Network failure/);
});

test('exact page boundary finishes without duplicate rows', async () => {
  const rows = Array.from({ length: 500 }, () => ({ exercise: { id: 'bench', name: 'Bench' } }));
  const { hook, requests } = loadHook('../src/features/workouts/useExercises.ts', rows);
  const exercises = await hook.useLoggedExercises('test-user').queryFn({ signal: new AbortController().signal });
  assert.equal(exercises[0].set_count, 500);
  assert.equal(requests.length, 2);
});
