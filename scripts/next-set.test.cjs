const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const ts = require('typescript');

function load(filename, mocks = {}) {
  const file = path.resolve(__dirname, '..', filename);
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(source, { exports, require: (name) => {
    if (mocks[name]) return mocks[name];
    if (name === '@/src/utils/units') return load('src/utils/units.ts');
    return require(name);
  } });
  return exports;
}
const { nextSetLabel } = load('src/features/workouts/nextSet.ts');
const block = (id, name, unit = 'kg', count = 3) => ({
  exercise: { id, name, display_unit: unit }, target_sets: count,
});
const set = (id, number) => ({ exercise_id: id, set_number: number });
const targetMap = (id, number, reps = 8, kg = 80) => new Map([[id, new Map([[number, { reps, weight_kg: kg }]])]]);

test('notification describes the next set, not the just-completed set', () => {
  assert.equal(nextSetLabel([block('bench', 'Bench Press (Barbell)')], [], set('bench', 1), targetMap('bench', 2)),
    'Bench Press (Barbell) · Set 2 of 3 · 8 reps × 80 kg');
});
test('advances exercises and uses the next exercise targets in pounds', () => {
  const label = nextSetLabel([block('bench', 'Bench'), block('row', 'Row', 'lbs')],
    [set('bench', 1), set('bench', 2)], set('bench', 3), targetMap('row', 1, 12, 45.3593));
  assert.equal(label, 'Row · Set 1 of 3 · 12 reps × 100 lbs');
});
test('skips out-of-order completed sets and includes added set rows', () => {
  const blocks = [block('bench', 'Bench')];
  const targets = targetMap('bench', 4, 6, 85);
  assert.equal(nextSetLabel(blocks, [set('bench', 1), set('bench', 3)], set('bench', 2), targets),
    'Bench · Set 4 of 4 · 6 reps × 85 kg');
});
test('unknown targets are explicit, zero weight is bodyweight, and completed plans do not invent sets', () => {
  assert.match(nextSetLabel([block('bench', 'Bench')], [], set('bench', 1), new Map()), /Reps not set × weight not set/);
  assert.match(nextSetLabel([block('pullup', 'Pull-up')], [], set('pullup', 1), targetMap('pullup', 2, 5, 0)), /5 reps × bodyweight/);
  assert.equal(nextSetLabel([block('bench', 'Bench')], [set('bench', 1), set('bench', 2)], set('bench', 3), new Map()),
    'All planned sets complete. Finish your workout when ready.');
});
test('scheduled notification and adjusted timer retain the full target details', async () => {
  const scheduled = [];
  const cancelled = [];
  const notifications = {
    SchedulableTriggerInputTypes: { TIME_INTERVAL: 'timeInterval' },
    scheduleNotificationAsync: async (options) => { scheduled.push(options); return `notification-${scheduled.length}`; },
    cancelScheduledNotificationAsync: async (id) => { cancelled.push(id); },
  };
  const { useRestTimer } = load('src/features/workouts/useRestTimer.ts', { 'expo-notifications': notifications });
  const label = 'Bench Press · Set 2 of 3 · 8 reps × 80 kg';
  useRestTimer.getState().startRest('session', label, 90);
  await Promise.resolve();
  useRestTimer.getState().adjustRest(15);
  await Promise.resolve();
  assert.equal(scheduled.length, 2);
  assert.equal(scheduled[0].content.body, label);
  assert.equal(scheduled[1].content.body, label);
  assert.equal(scheduled[1].content.title, 'Rest complete · Next set');
  assert.ok(cancelled.includes('notification-1'));
  useRestTimer.getState().clearRest('session');
  assert.equal(useRestTimer.getState().rest, null);
});
