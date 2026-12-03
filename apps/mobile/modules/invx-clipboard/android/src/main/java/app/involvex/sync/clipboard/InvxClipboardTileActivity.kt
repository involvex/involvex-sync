package app.involvex.sync.clipboard

import android.app.Activity
import android.os.Bundle
import android.os.Handler
import android.os.Looper

/**
 * Translucent trampoline launched from the Quick Settings tile so Android 10+
 * allows a clipboard read while this process is briefly focused.
 */
class InvxClipboardTileActivity : Activity() {
  private var finished = false
  private val handler = Handler(Looper.getMainLooper())

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    overridePendingTransition(0, 0)
  }

  override fun onResume() {
    super.onResume()
    // Defer one frame so focus / clipboard access settles on OEM skins.
    handler.post {
      if (finished || isFinishing) return@post
      InvxClipboardBridge.readFocusedClipboardForQuickSend(this)
      finishQuiet()
    }
  }

  override fun onPause() {
    super.onPause()
    overridePendingTransition(0, 0)
  }

  private fun finishQuiet() {
    if (finished) return
    finished = true
    finish()
    overridePendingTransition(0, 0)
  }
}
