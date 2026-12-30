// The Health Connect library asks for Android 8, the app supports Android 7. The module checks the version
// before it touches the library, so older phones only miss this one feature.
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

const LIBS = ['androidx.health.connect.client', 'androidx.health.platform.client', 'androidx.health.connect.client.proto', 'androidx.health.connect.client.external.protobuf'];

module.exports = (config) =>
  withAndroidManifest(config, (c) => {
    AndroidConfig.Manifest.ensureToolsAvailable(c.modResults);
    c.modResults.manifest['uses-sdk'] = [{ $: { 'tools:overrideLibrary': LIBS.join(',') } }];
    return c;
  });
