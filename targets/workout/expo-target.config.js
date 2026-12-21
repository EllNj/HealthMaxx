/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: 'widget',
  name: 'HealthMaxxWorkout',
  displayName: 'HealthMaxx Workout',
  bundleIdentifier: '.workout',
  deploymentTarget: '17.0',
  frameworks: ['ActivityKit', 'AppIntents', 'SwiftUI', 'WidgetKit', 'Security', 'UserNotifications'],
  // No APNs entitlement; workout actions execute in the main app process.
  // The plugin may inherit the main app's food-import App Group.
  entitlements: {},
};
