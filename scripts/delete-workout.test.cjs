const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const ts = require('typescript');

function loadDeletion(error = null) {
  const calls = [];
  const invalidated = [];
  const removed = [];
  const query = {};
  for (const method of ['delete', 'eq', 'not', 'select']) query[method] = (...args) => {
    calls.push([method, ...args]);
    return query;
  };
  query.single = async () => ({ error });
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(path.resolve(__dirname, '../src/features/workouts/useSessions.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(source, { exports, require: (specifier) => {
    if (specifier === '@/src/lib/supabase') return { supabase: { from: (table) => {
      assert.equal(table, 'workout_sessions'); return query;
    } } };
    if (specifier === '@tanstack/react-query') return {
      useMutation: (options) => options,
      useQueryClient: () => ({
        invalidateQueries: ({ queryKey }) => invalidated.push(queryKey[0]),
        removeQueries: ({ queryKey }) => removed.push([...queryKey]),
      }),
    };
    throw new Error(`Unexpected runtime import ${specifier}`);
  } });
  return { mutation: exports.useDeleteCompletedSession(), calls, invalidated, removed };
}

test('deletion is scoped to the requested completed workout and signed-in owner', async () => {
  const { mutation, calls, invalidated, removed } = loadDeletion();
  const input = { id: 'test-workout', userId: 'test-user' };
  await mutation.mutationFn(input);
  assert.deepEqual(calls, [
    ['delete'], ['eq', 'id', 'test-workout'], ['eq', 'user_id', 'test-user'],
    ['not', 'ended_at', 'is', null], ['select', 'id'],
  ]);
  mutation.onSuccess(undefined, input);
  for (const key of ['session_history', 'weekly_volume', 'exercise_progress', 'logged_exercises', 'last_performance']) {
    assert.ok(invalidated.includes(key), `Refresh ${key} after deletion`);
  }
  assert.ok(removed.every(([, id]) => id === 'test-workout'));
});

test('a rejected or missing workout deletion propagates failure', async () => {
  const { mutation } = loadDeletion(new Error('Workout not found or permission denied'));
  await assert.rejects(() => mutation.mutationFn({ id: 'test-workout', userId: 'test-user' }), /Workout not found/);
});
