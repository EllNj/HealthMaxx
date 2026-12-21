/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: 'widget',
  name: 'HealthMaxxWorkout',
  displayName: 'HealthMaxx Workout',
  bundleIdentifier: '.workout',
  deploymentTarget: '17.0',
  frameworks: ['ActivityKit', 'AppIntents', 'SwiftUI', 'WidgetKit', 'Security', 'UserNotifications'],
  // No App Groups or APNs entitlements: actions execute in the main app process.
  entitlements: {},
};
