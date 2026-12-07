const { withAndroidManifest, AndroidConfig } = require("expo/config-plugins");

const SERVICE_NAME = "app.involvex.sync.screenstream.InvxScreenStreamService";
const ACTIVITY_NAME =
  "app.involvex.sync.screenstream.InvxScreenStreamConsentActivity";

/**
 * mediaProjection FGS permissions + host-app service/activity entries.
 * Matches other invx-* plugins (`AndroidConfig.Permissions.withPermissions`).
 */
function withInvxScreenStream(config) {
  config = AndroidConfig.Permissions.withPermissions(config, [
    "android.permission.FOREGROUND_SERVICE",
    "android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION",
    "android.permission.POST_NOTIFICATIONS",
    "android.permission.INTERNET",
    "android.permission.ACCESS_NETWORK_STATE",
  ]);

  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults;
    let app;
    try {
      app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
    } catch {
      return cfg;
    }

    app.service = app.service || [];
    if (!app.service.some((s) => s.$?.["android:name"] === SERVICE_NAME)) {
      app.service.push({
        $: {
          "android:name": SERVICE_NAME,
          "android:exported": "false",
          "android:foregroundServiceType": "mediaProjection",
        },
      });
    }

    app.activity = app.activity || [];
    if (!app.activity.some((a) => a.$?.["android:name"] === ACTIVITY_NAME)) {
      app.activity.push({
        $: {
          "android:name": ACTIVITY_NAME,
          "android:exported": "false",
          "android:excludeFromRecents": "true",
          "android:noHistory": "true",
          "android:theme": "@android:style/Theme.Translucent.NoTitleBar",
          "android:taskAffinity": "",
          "android:finishOnTaskLaunch": "true",
        },
      });
    }

    return cfg;
  });
}

module.exports = withInvxScreenStream;
