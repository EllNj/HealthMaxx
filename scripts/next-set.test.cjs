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
const { nextSetLabel, suggestedSets } = load('src/features/workouts/nextSet.ts');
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

test('live plan starts at the selected exercise and wraps around without dropping unfinished sets', () => {
  const plan = suggestedSets([block('bench', 'Bench', 'kg', 2), block('row', 'Row', 'kg', 2)],
    [set('row', 1)], targetMap('row', 2, 12, 40), 'row');
  assert.equal(plan.map((item) => item.key).join(','), 'row:2,bench:1,bench:2');
  assert.equal(plan[0].reps, 12);
  assert.equal(plan[0].weightKg, 40);
  assert.equal(plan[0].restSeconds, 90);
  assert.equal(plan[1].reps, null);
  assert.equal(plan[1].weightKg, null);
});

test('live plan includes extra rows, bodyweight targets, and an explicitly disabled rest', () => {
  const plan = suggestedSets([{ ...block('pullup', 'Pull-up', 'kg', 1), rest_seconds: 0 }],
    [set('pullup', 1)], targetMap('pullup', 2, 5, 0));
  assert.equal(plan.length, 1);
  assert.equal(plan[0].setLabel, 'Set 2 of 2');
  assert.equal(plan[0].weightKg, 0);
  assert.equal(plan[0].targetLabel, '5 reps × bodyweight');
  assert.equal(plan[0].restSeconds, 0);
});

test('Live Activities support dotted iOS versions and gracefully skip older builds and platforms', () => {
  const bridge = {};
  const available = (OS, Version, module = bridge) => load('src/features/workouts/liveActivity.ts', {
    'react-native': { Platform: { OS, Version }, NativeModules: { HealthMaxxLiveActivity: module } },
  }).liveActivity;
  assert.equal(available('ios', '17.0.1'), bridge);
  assert.equal(available('ios', '18.5'), bridge);
  assert.equal(available('ios', '16.7.1'), null);
  assert.equal(available('android', 35), null);
  assert.equal(available('web', undefined), null);
  assert.equal(available('ios', '18.5', null), null);
});

test('supersets alternate by round and rest after the pair, including notifications',()=>{
  const blocks=[{...block('bench','Bench','kg',2),rest_seconds:90,superset_group:'pair'},
    {...block('row','Row','kg',2),rest_seconds:90,superset_group:'pair'}];
  const plan=suggestedSets(blocks,[],new Map(),'row');
  assert.equal(plan.map(set=>set.key).join(','),'bench:1,row:1,bench:2,row:2');
  assert.equal(plan.map(set=>set.restSeconds).join(','),'0,90,0,90');
  assert.match(nextSetLabel(blocks,[],set('bench',1),new Map()),/^Row · Set 1/);
  assert.match(nextSetLabel(blocks,[set('bench',1)],set('row',1),new Map()),/^Bench · Set 2/);
});

test('adopting a native timer preserves overtime and does not schedule a second notification', () => {
  let schedules = 0;
  const { useRestTimer } = load('src/features/workouts/useRestTimer.ts', {
    'expo-notifications': {
      scheduleNotificationAsync: () => { schedules++; return Promise.resolve('duplicate'); },
      cancelScheduledNotificationAsync: () => Promise.resolve(),
    },
  });
  const endsAt = Date.now() - 30_000;
  const rest = { sessionId: 'session', endsAt, nextSetLabel: 'Row · Set 2 of 3' };
  useRestTimer.getState().adoptRest(rest, 'native-notification', 123);
  assert.equal(useRestTimer.getState().rest.endsAt, endsAt);
  assert.equal(useRestTimer.getState().notificationId, 'native-notification');
  assert.equal(useRestTimer.getState().updatedAt, 123);
  assert.equal(schedules, 0);
  useRestTimer.getState().clearRest('different-session');
  assert.equal(useRestTimer.getState().rest, rest);
  useRestTimer.getState().adoptRest(null, null, 124);
  assert.equal(useRestTimer.getState().rest, null);
  assert.equal(useRestTimer.getState().updatedAt, 124);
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
