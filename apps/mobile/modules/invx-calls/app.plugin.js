const { AndroidConfig } = require("expo/config-plugins");

/**
 * Call state, CallLog history, and dial-out. Runtime grant stays on the phone.
 */
function withInvxCalls(config) {
  return AndroidConfig.Permissions.withPermissions(config, [
    "android.permission.READ_PHONE_STATE",
    "android.permission.READ_CALL_LOG",
    "android.permission.CALL_PHONE",
  ]);
}

module.exports = withInvxCalls;
