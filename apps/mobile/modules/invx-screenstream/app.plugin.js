const { withAndroidPermissions } = require("expo/config-plugins");

/**
 * Ensures mediaProjection FGS permissions are on the host app.
 * Service + consent activity come from this module's AndroidManifest merge.
 */
function withInvxScreenStream(config) {
  return withAndroidPermissions(config, [
    "android.permission.FOREGROUND_SERVICE",
    "android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION",
    "android.permission.POST_NOTIFICATIONS",
    "android.permission.INTERNET",
    "android.permission.ACCESS_NETWORK_STATE",
  ]);
}

module.exports = withInvxScreenStream;
