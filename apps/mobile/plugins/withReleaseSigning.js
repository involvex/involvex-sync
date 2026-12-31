const { withAppBuildGradle } = require("expo/config-plugins");

const MARKER = "INVOLVEX_RELEASE_SIGNING";

/**
 * Apply a release signing config only when every keystore value is present.
 * Values come from the environment or from a gitignored keystore.properties
 * next to the Expo project. Missing values leave Expo's default signing alone
 * so local debug and unsigned release builds keep working.
 *
 * Never commit the keystore, the passwords, or keystore.properties.
 */
const SIGNING_BLOCK = `
// ${MARKER}: release signing is opt-in and reads names only from the environment
// or from ../keystore.properties (gitignored). Absent values change nothing.
def involvexProp = { String envName, String propName ->
    def fromEnv = System.getenv(envName)
    if (fromEnv != null && !fromEnv.trim().isEmpty()) {
        return fromEnv.trim()
    }
    def propsFile = new File(rootProject.projectDir.parentFile, "keystore.properties")
    if (!propsFile.exists()) {
        return null
    }
    def props = new Properties()
    propsFile.withInputStream { props.load(it) }
    def fromFile = props.getProperty(propName)
    return (fromFile != null && !fromFile.trim().isEmpty()) ? fromFile.trim() : null
}
def involvexStorePath = involvexProp("INVOLVEX_ANDROID_KEYSTORE_PATH", "storeFile")
def involvexStorePassword = involvexProp("INVOLVEX_ANDROID_KEYSTORE_PASSWORD", "storePassword")
def involvexKeyAlias = involvexProp("INVOLVEX_ANDROID_KEY_ALIAS", "keyAlias")
def involvexKeyPassword = involvexProp("INVOLVEX_ANDROID_KEY_PASSWORD", "keyPassword")
if (involvexStorePath && involvexStorePassword && involvexKeyAlias && involvexKeyPassword) {
    android.signingConfigs {
        involvexRelease {
            storeFile file(involvexStorePath)
            storePassword involvexStorePassword
            keyAlias involvexKeyAlias
            keyPassword involvexKeyPassword
        }
    }
    android.buildTypes.release.signingConfig android.signingConfigs.involvexRelease
}
`;

function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== "groovy") {
      return cfg;
    }
    if (cfg.modResults.contents.includes(MARKER)) {
      return cfg;
    }
    cfg.modResults.contents += `\n${SIGNING_BLOCK}\n`;
    return cfg;
  });
}

module.exports = withReleaseSigning;
