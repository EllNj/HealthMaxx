const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const ts = require('typescript');
const exportsObject = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/features/auth/AuthSessionStore.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { exports: exportsObject });

test('one auth listener serves consumers, clears account state, and ignores a stale startup response', async () => {
  let callback, finishStartup, subscriptions = 0, clears = 0, notifications = 0;
  const store = new exportsObject.AuthSessionStore({
    onAuthStateChange: (cb) => { subscriptions++; callback = cb; },
    getSession: () => new Promise((resolve) => { finishStartup = resolve; }),
  }, () => { clears++; });
  const unsubscribe = store.subscribe(() => { notifications++; });
  store.subscribe(() => {});
  callback('SIGNED_IN', { user: { id: 'first' } });
  finishStartup({ data: { session: null } });
  await Promise.resolve();
  assert.equal(store.getSnapshot().session.user.id, 'first');
  assert.equal(subscriptions, 1);
  callback('TOKEN_REFRESHED', { user: { id: 'first' } });
  assert.equal(clears, 0);
  callback('SIGNED_IN', { user: { id: 'second' } });
  assert.equal(clears, 1);
  unsubscribe();
  callback('SIGNED_OUT', null);
  assert.equal(clears, 2);
  assert.equal(notifications, 3);
});
