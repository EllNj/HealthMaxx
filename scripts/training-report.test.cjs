const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const ts = require('typescript');
const exportsForTest = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/features/workouts/trainingReport.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText, { exports: exportsForTest, require });
const { summarizeTraining, trainingCsv } = exportsForTest;
const base = { id: 'set', session_id: 'session', set_number: 1, reps: 10, weight_kg: 60,
  rpe: 8, is_warmup: false, exercise: { name: 'Bench, barbell', muscle_group: 'chest' },
  session: { name: '=SUM(1,2)', started_at: '2026-01-01T12:00:00Z', ended_at: '2026-01-01T13:00:00Z', notes: 'First line\nSecond line' } };
test('reports exclude warmup volume and count unique sessions and uncategorised sets', () => {
  const result = summarizeTraining([base, { ...base, is_warmup: true }, { ...base, session_id: 'second', exercise: { name: 'Other', muscle_group: null } }]);
  assert.equal(result.sessions, 2); assert.equal(result.workingSets, 2); assert.equal(result.volumeKg, 1200);
  assert.equal(result.muscles.find(([name]) => name === 'uncategorised')[1], 1);
});
test('CSV preserves quoted names and multiline notes, exports kg and escapes spreadsheet formulas', () => {
  const csv = trainingCsv([base]);
  const parsed = require('papaparse').parse(csv, { header: true }).data[0];
  assert.equal(parsed['Exercise Name'], 'Bench, barbell');
  assert.equal(parsed['Workout Notes'], base.session.notes);
  assert.equal(parsed['Workout Name'], "'=SUM(1,2)");
  assert.equal(parsed.Duration, '3600'); assert.equal(parsed['Weight Unit'], 'kg'); assert.equal(parsed.RPE, '8');
});
