const { AndroidConfig } = require("expo/config-plugins");

/**
 * SMS/MMS inbox. Runtime grant stays on the phone.
 */
function withInvxSms(config) {
  return AndroidConfig.Permissions.withPermissions(config, [
    "android.permission.READ_SMS",
    "android.permission.SEND_SMS",
    "android.permission.RECEIVE_SMS",
  ]);
}

module.exports = withInvxSms;
