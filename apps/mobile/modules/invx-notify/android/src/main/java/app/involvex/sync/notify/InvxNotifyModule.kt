package app.involvex.sync.notify

import android.content.ComponentName
import android.content.Intent
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class InvxNotifyModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("InvxNotify")
    Events("onNotification", "onMediaState")

    OnCreate {
      InvxNotifyBridge.onNotification = { payload ->
        sendEvent("onNotification", payload)
      }
      InvxNotifyBridge.onMediaState = { payload ->
        sendEvent("onMediaState", payload)
      }
    }

    OnDestroy {
      InvxNotifyBridge.onNotification = null
      InvxNotifyBridge.onMediaState = null
    }

    AsyncFunction("isMirrorEnabled") {
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      InvxNotifyBridge.isMirrorEnabled(context)
    }

    AsyncFunction("setMirrorEnabled") { enabled: Boolean ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      InvxNotifyBridge.setMirrorEnabled(context, enabled)
      true
    }

    AsyncFunction("isListenerGranted") {
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val flat =
        Settings.Secure.getString(
          context.contentResolver,
          "enabled_notification_listeners",
        ) ?: return@AsyncFunction false
      val cn = ComponentName(context, InvxNotifyListenerService::class.java)
      flat.split(':').any { it.equals(cn.flattenToString(), ignoreCase = true) }
    }

    AsyncFunction("openListenerSettings") {
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP_MR1) {
        Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
      } else {
        Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS")
      }
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
      true
    }

    AsyncFunction("isMediaEnabled") {
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      InvxNotifyBridge.isMediaEnabled(context)
    }

    AsyncFunction("setMediaEnabled") { enabled: Boolean ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      InvxNotifyBridge.setMediaEnabled(context, enabled)
      true
    }

    AsyncFunction("getMediaState") {
      val listener = InvxNotifyBridge.listener
        ?: return@AsyncFunction mapOf(
          "title" to "",
          "artist" to "",
          "album" to "",
          "playback" to "none",
          "packageName" to "",
          "ts" to System.currentTimeMillis(),
        )
      listener.currentMediaState()
    }

    AsyncFunction("controlMedia") { action: String ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      if (!InvxNotifyBridge.isMediaEnabled(context)) {
        return@AsyncFunction mapOf("ok" to false, "error" to "media control disabled")
      }
      val listener = InvxNotifyBridge.listener
        ?: return@AsyncFunction mapOf("ok" to false, "error" to "listener not connected")
      val (ok, error) = listener.applyMediaControl(action)
      if (ok) {
        mapOf("ok" to true)
      } else {
        mapOf("ok" to false, "error" to error)
      }
    }

    AsyncFunction("replyToNotification") { notificationKey: String, text: String ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      if (!InvxNotifyBridge.isMirrorEnabled(context)) {
        return@AsyncFunction mapOf("ok" to false, "error" to "mirror disabled")
      }
      val listener = InvxNotifyBridge.listener
        ?: return@AsyncFunction mapOf("ok" to false, "error" to "listener not connected")
      val (ok, error) = listener.replyToNotification(notificationKey, text)
      if (ok) {
        mapOf("ok" to true)
      } else {
        mapOf("ok" to false, "error" to error)
      }
    }
  }
}
