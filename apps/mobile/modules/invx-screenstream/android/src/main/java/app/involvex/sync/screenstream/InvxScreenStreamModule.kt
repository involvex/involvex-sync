package app.involvex.sync.screenstream

import android.content.Intent
import android.os.Handler
import android.os.Looper
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.Promise

class InvxScreenStreamModule : Module() {
  private val mainHandler = Handler(Looper.getMainLooper())

  override fun definition() = ModuleDefinition {
    Name("InvxScreenStream")
    Events("onStatus", "onStopped")

    OnCreate {
      InvxScreenStreamBridge.onStatus = { map ->
        mainHandler.post {
          sendEvent("onStatus", map)
        }
      }
      InvxScreenStreamBridge.onStopped = { reason ->
        mainHandler.post {
          sendEvent("onStopped", mapOf("reason" to reason))
        }
      }
    }

    OnDestroy {
      InvxScreenStreamBridge.onStatus = null
      InvxScreenStreamBridge.onStopped = null
    }

    AsyncFunction("start") { options: Map<String, Any?>, promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.reject("NO_CONTEXT", "React context missing", null)
        return@AsyncFunction
      }
      if (InvxScreenStreamBridge.listening) {
        promise.resolve(InvxScreenStreamBridge.statusMap())
        return@AsyncFunction
      }
      val port =
        (options["port"] as? Number)?.toInt()
          ?: InvxScreenStreamBridge.DEFAULT_PORT
      val maxEdge =
        (options["maxEdge"] as? Number)?.toInt()
          ?: InvxScreenStreamBridge.maxEdge
      val jpegQuality =
        (options["jpegQuality"] as? Number)?.toInt()
          ?: InvxScreenStreamBridge.jpegQuality
      val fps =
        (options["fps"] as? Number)?.toInt()
          ?: InvxScreenStreamBridge.fps
      val pinEnabled = options["pinEnabled"] as? Boolean ?: true
      val pin = options["pin"] as? String

      InvxScreenStreamBridge.maxEdge = maxEdge
      InvxScreenStreamBridge.jpegQuality = jpegQuality
      InvxScreenStreamBridge.fps = fps
      InvxScreenStreamBridge.pinEnabled = pinEnabled

      val intent =
        Intent(context, InvxScreenStreamConsentActivity::class.java).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          putExtra(InvxScreenStreamService.EXTRA_PORT, port)
          putExtra(InvxScreenStreamService.EXTRA_MAX_EDGE, maxEdge)
          putExtra(InvxScreenStreamService.EXTRA_JPEG_QUALITY, jpegQuality)
          putExtra(InvxScreenStreamService.EXTRA_FPS, fps)
          putExtra(InvxScreenStreamService.EXTRA_PIN_ENABLED, pinEnabled)
          if (!pin.isNullOrBlank()) {
            putExtra(InvxScreenStreamService.EXTRA_PIN, pin)
          }
        }
      try {
        context.startActivity(intent)
        promise.resolve(null)
      } catch (e: Exception) {
        promise.reject("START_FAILED", e.message, e)
      }
    }

    AsyncFunction("stop") { promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.reject("NO_CONTEXT", "React context missing", null)
        return@AsyncFunction
      }
      val intent =
        Intent(context, InvxScreenStreamService::class.java).apply {
          action = InvxScreenStreamService.ACTION_STOP
        }
      context.startService(intent)
      promise.resolve(null)
    }

    AsyncFunction("getStatus") { promise: Promise ->
      promise.resolve(InvxScreenStreamBridge.statusMap())
    }

    AsyncFunction("setImageSettings") { options: Map<String, Any?>, promise: Promise ->
      (options["maxEdge"] as? Number)?.toInt()?.let {
        InvxScreenStreamBridge.maxEdge = it.coerceIn(320, 2560)
      }
      (options["jpegQuality"] as? Number)?.toInt()?.let {
        InvxScreenStreamBridge.jpegQuality = it.coerceIn(20, 95)
      }
      (options["fps"] as? Number)?.toInt()?.let {
        InvxScreenStreamBridge.fps = it.coerceIn(1, 30)
      }
      InvxScreenStreamBridge.emitStatus()
      promise.resolve(InvxScreenStreamBridge.statusMap())
    }
  }
}
