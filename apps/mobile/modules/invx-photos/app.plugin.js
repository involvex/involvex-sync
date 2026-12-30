const { AndroidConfig } = require("expo/config-plugins");

/**
 * MediaStore photo browser. Runtime grant stays on the phone.
 */
function withInvxPhotos(config) {
  return AndroidConfig.Permissions.withPermissions(config, [
    "android.permission.READ_EXTERNAL_STORAGE",
    "android.permission.READ_MEDIA_IMAGES",
    "android.permission.READ_MEDIA_VISUAL_USER_SELECTED",
  ]);
}

module.exports = withInvxPhotos;
