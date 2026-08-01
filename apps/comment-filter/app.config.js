const appConfig = require('./app.json');

const requiredPlugins = [
  './plugins/with-android-api36',
  'react-native-edge-to-edge',
];

function getPluginName(plugin) {
  return Array.isArray(plugin) ? plugin[0] : plugin;
}

const configuredPlugins = appConfig.expo.plugins ?? [];
const plugins = [...configuredPlugins];

for (const plugin of requiredPlugins) {
  if (!configuredPlugins.some((configuredPlugin) => getPluginName(configuredPlugin) === plugin)) {
    plugins.push(plugin);
  }
}

module.exports = {
  expo: {
    ...appConfig.expo,
    android: {
      ...appConfig.expo.android,
      adaptiveIcon: {
        ...appConfig.expo.android?.adaptiveIcon,
        foregroundImage: './assets/adaptive-icon.png',
        backgroundColor: '#0b57d0',
      },
      edgeToEdgeEnabled: true,
    },
    plugins,
  },
};
