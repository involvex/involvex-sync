package app.involvex.sync.screenstream

import android.app.Activity
import android.content.Intent
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Bundle
import android.util.Log

/**
 * Translucent trampoline that requests MediaProjection consent, then starts
 * [InvxScreenStreamService]. Capture cannot be started remotely.
 */
class InvxScreenStreamConsentActivity : Activity() {
  private var launched = false

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    overridePendingTransition(0, 0)
    if (launched) return
    launched = true
    val mgr = getSystemService(MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
    startActivityForResult(mgr.createScreenCaptureIntent(), REQ_CAPTURE)
  }

  @Deprecated("Deprecated in Java")
  override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
    super.onActivityResult(requestCode, resultCode, data)
    if (requestCode != REQ_CAPTURE) {
      finishQuiet()
      return
    }
    if (resultCode != RESULT_OK || data == null) {
      Log.i(TAG, "screen capture consent denied")
      InvxScreenStreamBridge.onStopped?.invoke("consent_denied")
      InvxScreenStreamBridge.emitStatus()
      finishQuiet()
      return
    }

    val service =
      Intent(this, InvxScreenStreamService::class.java).apply {
        action = InvxScreenStreamService.ACTION_START
        putExtra(InvxScreenStreamService.EXTRA_RESULT_CODE, resultCode)
        putExtra(InvxScreenStreamService.EXTRA_RESULT_DATA, data)
        putExtra(
          InvxScreenStreamService.EXTRA_PORT,
          intent.getIntExtra(
            InvxScreenStreamService.EXTRA_PORT,
            InvxScreenStreamBridge.DEFAULT_PORT,
          ),
        )
        putExtra(
          InvxScreenStreamService.EXTRA_MAX_EDGE,
          intent.getIntExtra(
            InvxScreenStreamService.EXTRA_MAX_EDGE,
            InvxScreenStreamBridge.maxEdge,
          ),
        )
        putExtra(
          InvxScreenStreamService.EXTRA_JPEG_QUALITY,
          intent.getIntExtra(
            InvxScreenStreamService.EXTRA_JPEG_QUALITY,
            InvxScreenStreamBridge.jpegQuality,
          ),
        )
        putExtra(
          InvxScreenStreamService.EXTRA_FPS,
          intent.getIntExtra(
            InvxScreenStreamService.EXTRA_FPS,
            InvxScreenStreamBridge.fps,
          ),
        )
        putExtra(
          InvxScreenStreamService.EXTRA_PIN_ENABLED,
          intent.getBooleanExtra(InvxScreenStreamService.EXTRA_PIN_ENABLED, true),
        )
        intent.getStringExtra(InvxScreenStreamService.EXTRA_PIN)?.let {
          putExtra(InvxScreenStreamService.EXTRA_PIN, it)
        }
      }
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        startForegroundService(service)
      } else {
        startService(service)
      }
    } catch (e: Exception) {
      Log.e(TAG, "failed to start stream service: ${e.message}", e)
      InvxScreenStreamBridge.onStopped?.invoke("start_failed")
    }
    finishQuiet()
  }

  override fun onPause() {
    super.onPause()
    overridePendingTransition(0, 0)
  }

  private fun finishQuiet() {
    finish()
    overridePendingTransition(0, 0)
  }

  companion object {
    private const val TAG = "InvxScreenStreamConsent"
    private const val REQ_CAPTURE = 17393
  }
}
