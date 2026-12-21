// Generate a disposable iOS project with the SDK's own Expo mod compiler.
// This validates target wiring on Windows; it does NOT compile Swift or test signing.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

(async () => {
  const root = path.resolve(__dirname, '..');
  fs.mkdirSync(path.join(root, '.expo'), { recursive: true });
  const scratch = fs.mkdtempSync(path.join(root, '.expo/live-native-check-'));
  for (const name of ['package.json', 'app.json', 'targets', 'assets']) {
    fs.cpSync(path.join(root, name), path.join(scratch, name), { recursive: true });
  }
  const cliRoot = path.dirname(require.resolve('@expo/cli/package.json', { paths: [path.join(root, 'node_modules/expo')] }));
  const { getConfig } = require('@expo/config');
  const { updateFromTemplateAsync } = require(path.join(cliRoot, 'build/src/prebuild/updateFromTemplate.js'));
  const { configureProjectAsync } = require(path.join(cliRoot, 'build/src/prebuild/configureProjectAsync.js'));
  const config = getConfig(scratch, { skipSDKVersionRequirement: true });
  const result = await updateFromTemplateAsync(scratch, {
    exp: config.exp, pkg: config.pkg, platforms: ['ios'],
    template: { type: 'file', uri: path.join(root, 'node_modules/expo/template.tgz') },
    templateDirectory: path.join(scratch, 'template'), skipDependencyUpdate: ['*'],
  });
  await configureProjectAsync(scratch, { platforms: ['ios'], exp: config.exp, templateChecksum: result.templateChecksum });
  const ios = path.join(scratch, 'ios');
  const projectDir = fs.readdirSync(ios).find((name) => name.endsWith('.xcodeproj'));
  const projectText = fs.readFileSync(path.join(ios, projectDir, 'project.pbxproj'), 'utf8');
  assert.ok(projectText.includes('HealthMaxxWorkout'), 'Widget target is present');
  assert.ok(projectText.includes('com.ellisnjie.healthmaxx.workout'), 'Widget bundle identifier is present');
  assert.ok(projectText.includes('HealthMaxxBridge.m'), 'Main app includes the Objective-C registration');
  assert.ok(projectText.includes('HealthMaxxBridge.swift'), 'Main app includes the native bridge');
  assert.ok(projectText.includes('ConfirmWorkoutSet.swift'), 'Intent source is shared with the app');
  assert.ok(projectText.includes('HealthMaxxShare'), 'Photo share target is present');
  assert.ok(projectText.includes('com.ellisnjie.healthmaxx.share'), 'Share bundle identifier is present');
  for (const file of ['FoodCaptureStore.swift', 'FoodCaptureBridge.swift', 'FoodCaptureBridge.m', 'FoodCaptureIntents.swift']) {
    assert.ok(projectText.replaceAll('\\\\', '/').includes(`_shared/${file}`), `${file} is shared with the main app`);
  }
  const plist = require('@expo/plist').default;
  const shareInfo = plist.parse(fs.readFileSync(path.join(scratch, 'targets/share/Info.plist'), 'utf8'));
  assert.equal(shareInfo.NSExtension.NSExtensionAttributes.NSExtensionActivationRule.NSExtensionActivationSupportsImageWithMaxCount, 1);
  assert.equal(shareInfo.NSExtension.NSExtensionPrincipalClass, '$(PRODUCT_MODULE_NAME).ShareViewController');
  assert.equal(shareInfo.HealthMaxxCaptureKeychainGroup, 'com.ellisnjie.healthmaxx.capture');
  const shareEntitlements = plist.parse(fs.readFileSync(path.join(scratch, 'targets/share/generated.entitlements'), 'utf8'));
  assert.equal(shareEntitlements['com.apple.security.application-groups'][0], 'group.com.ellisnjie.healthmaxx');
  assert.deepEqual(shareEntitlements['keychain-access-groups'], ['$(AppIdentifierPrefix)com.ellisnjie.healthmaxx.capture']);
  const mainEntitlements = plist.parse(fs.readFileSync(path.join(ios, 'HealthMaxx/HealthMaxx.entitlements'), 'utf8'));
  assert.equal(mainEntitlements['keychain-access-groups'][0], '$(AppIdentifierPrefix)com.ellisnjie.healthmaxx',
    'Main app keeps its private default Keychain group ahead of the capture-only group');
  console.log('iOS target generation passed. Swift compilation and device signing still require an EAS/macOS build.');
  console.log(`Disposable project: ${scratch}`);
})().catch((error) => { console.error(error); process.exitCode = 1; });
