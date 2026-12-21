const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const ts = require('typescript');

function load(OS, Version, bridge) {
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/features/food/foodCapture.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, Date, require: (name) => name === 'react-native'
    ? { Platform: { OS, Version }, NativeModules: { HealthMaxxFoodCapture: bridge } } : require(name) });
  return exports;
}
test('capture registration is account-scoped and refreshes before expiration', () => {
  const { captureNeedsRegistration } = load('ios', '17.0.1', {});
  const state = { userId: 'first', deviceId: 'device', expiresAt: 3 * 86400000 };
  assert.equal(captureNeedsRegistration(state, 'first', 0), false);
  assert.equal(captureNeedsRegistration(state, 'other', 0), true);
  assert.equal(captureNeedsRegistration({ ...state, expiresAt: 86399999 }, 'first', 0), true);
  assert.equal(captureNeedsRegistration({ ...state, expiresAt: 0 }, 'first', 0), true);
});
test('older IPAs, older iOS, Android, and web keep working without the native integration', () => {
  const bridge = {};
  assert.equal(load('ios', '17.0.1', bridge).foodCapture, bridge);
  assert.equal(load('ios', '16.7', bridge).foodCapture, null);
  assert.equal(load('ios', '18.5', null).foodCapture, null);
  assert.equal(load('android', 35, bridge).foodCapture, null);
  assert.equal(load('web', undefined, bridge).foodCapture, null);
});
