module.exports = {
  type: 'share', name: 'HealthMaxxShare', bundleIdentifier: '.share',
  deploymentTarget: '17.0',
  frameworks: ['UIKit', 'UniformTypeIdentifiers', 'ImageIO', 'Security', 'AppIntents'],
  entitlements: {
    'com.apple.security.application-groups': ['group.com.ellisnjie.healthmaxx'],
    'keychain-access-groups': ['$(AppIdentifierPrefix)com.ellisnjie.healthmaxx.capture'],
  },
};
