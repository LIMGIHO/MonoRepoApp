const { withAndroidManifest } = require('@expo/config-plugins');

const withAndroidPip = (config) => {
    return withAndroidManifest(config, (config) => {
        const activities = config.modResults.manifest.application[0].activity;
        const mainActivity = activities.find(
            (activity) => activity['intent-filter']
        ) || activities[0];

        mainActivity.$['android:supportsPictureInPicture'] = 'true';
        return config;
    });
};

module.exports = withAndroidPip;
