const { withGradleProperties } = require('@expo/config-plugins');

const androidApi36Properties = {
  'android.buildToolsVersion': '36.0.0',
  'android.compileSdkVersion': '36',
  'android.targetSdkVersion': '36',
};

function withAndroidApi36(config) {
  return withGradleProperties(config, (gradleConfig) => {
    for (const [key, value] of Object.entries(androidApi36Properties)) {
      const existingProperty = gradleConfig.modResults.find(
        (property) => property.type === 'property' && property.key === key,
      );

      if (existingProperty) {
        existingProperty.value = value;
      } else {
        gradleConfig.modResults.push({ type: 'property', key, value });
      }
    }

    return gradleConfig;
  });
}

module.exports = withAndroidApi36;
