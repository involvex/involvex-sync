package app.involvex.sync.notify

import android.app.NotificationManager
import android.content.Context
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.os.Handler
import android.os.Looper
import android.provider.Settings

/**
 * Shared prefs + callback bridge between NotificationListenerService and the Expo module.
 * Phone quick controls (torch / DND / ringer / volume / brightness) live here so they
 * do not depend on the notification listener being connected.
 */
object InvxNotifyBridge {
  const val PREFS = "invx_notify"
  const val KEY_MIRROR = "mirror_enabled"
  const val KEY_MEDIA = "media_enabled"
  const val KEY_PHONE_CONTROL = "phone_control_enabled"
  const val OWN_PACKAGE = "app.involvex.sync"

  @Volatile
  var onNotification: ((Map<String, Any?>) -> Unit)? = null

  @Volatile
  var onNotificationRemoved: ((Map<String, Any?>) -> Unit)? = null

  @Volatile
  var onMediaState: ((Map<String, Any?>) -> Unit)? = null

  @Volatile
  var listener: InvxNotifyListenerService? = null

  @Volatile
  var torchOn: Boolean = false

  @Volatile
  private var torchWatching = false

  private val mainHandler = Handler(Looper.getMainLooper())

  private val torchCallback =
    object : CameraManager.TorchCallback() {
      override fun onTorchModeChanged(cameraId: String, enabled: Boolean) {
        torchOn = enabled
      }

      override fun onTorchModeUnavailable(cameraId: String) {
        torchOn = false
      }
    }

  fun isMirrorEnabled(context: Context): Boolean {
    return context
      .getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      .getBoolean(KEY_MIRROR, false)
  }

  fun setMirrorEnabled(context: Context, enabled: Boolean) {
    context
      .getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      .edit()
      .putBoolean(KEY_MIRROR, enabled)
      .apply()
  }

  fun isMediaEnabled(context: Context): Boolean {
    return context
      .getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      .getBoolean(KEY_MEDIA, false)
  }

  fun setMediaEnabled(context: Context, enabled: Boolean) {
    context
      .getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      .edit()
      .putBoolean(KEY_MEDIA, enabled)
      .apply()
    listener?.syncMediaWatch()
  }

  fun isPhoneControlEnabled(context: Context): Boolean {
    return context
      .getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      .getBoolean(KEY_PHONE_CONTROL, false)
  }

  fun setPhoneControlEnabled(context: Context, enabled: Boolean) {
    context
      .getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      .edit()
      .putBoolean(KEY_PHONE_CONTROL, enabled)
      .apply()
    if (enabled) {
      ensureTorchWatch(context)
    }
  }

  fun isNotificationPolicyGranted(context: Context): Boolean {
    val nm =
      context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        ?: return false
    return nm.isNotificationPolicyAccessGranted
  }

  fun canWriteSettings(context: Context): Boolean {
    return Settings.System.canWrite(context)
  }

  fun phoneQuickState(context: Context): Map<String, Any?> {
    ensureTorchWatch(context)
    val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
    val max = audio?.getStreamMaxVolume(AudioManager.STREAM_MUSIC) ?: 0
    val current = audio?.getStreamVolume(AudioManager.STREAM_MUSIC) ?: 0
    val volumePercent =
      if (max > 0) ((current * 100f) / max).toInt().coerceIn(0, 100) else null
    val brightnessAvailable = canWriteSettings(context)
    val brightnessPercent =
      try {
        val raw =
          Settings.System.getInt(
            context.contentResolver,
            Settings.System.SCREEN_BRIGHTNESS,
          )
        ((raw.coerceIn(0, 255) * 100f) / 255f).toInt().coerceIn(0, 100)
      } catch (_: Exception) {
        null
      }
    val dndAvailable = isNotificationPolicyGranted(context)
    val nm =
      context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
    val dnd =
      if (nm != null) {
        nm.currentInterruptionFilter != NotificationManager.INTERRUPTION_FILTER_ALL
      } else {
        false
      }
    val ringerMode =
      when (audio?.ringerMode) {
        AudioManager.RINGER_MODE_SILENT -> "silent"
        AudioManager.RINGER_MODE_VIBRATE -> "vibrate"
        else -> "normal"
      }
    return mapOf(
      "torch" to torchOn,
      "dnd" to dnd,
      "ringerMode" to ringerMode,
      "volumePercent" to volumePercent,
      "brightnessPercent" to brightnessPercent,
      "dndAvailable" to dndAvailable,
      "brightnessAvailable" to brightnessAvailable,
      "ts" to System.currentTimeMillis(),
    )
  }

  fun applyPhoneControl(
    context: Context,
    action: String,
    percent: Double?,
  ): Pair<Boolean, String> {
    if (!isPhoneControlEnabled(context)) {
      return false to "phone quick controls disabled"
    }
    return when (action) {
      "torch_on" -> setTorch(context, true)
      "torch_off" -> setTorch(context, false)
      "torch_toggle" -> setTorch(context, !torchOn)
      "dnd_on" -> setDnd(context, true)
      "dnd_off" -> setDnd(context, false)
      "ringer_silent" -> setRinger(context, AudioManager.RINGER_MODE_SILENT)
      "ringer_vibrate" -> setRinger(context, AudioManager.RINGER_MODE_VIBRATE)
      "ringer_normal" -> setRinger(context, AudioManager.RINGER_MODE_NORMAL)
      "volume_up" -> adjustVolume(context, AudioManager.ADJUST_RAISE)
      "volume_down" -> adjustVolume(context, AudioManager.ADJUST_LOWER)
      "volume_set" -> setVolume(context, percent)
      "brightness_set" -> setBrightness(context, percent)
      else -> false to "unknown action"
    }
  }

  private fun ensureTorchWatch(context: Context) {
    if (torchWatching) return
    val camera = context.getSystemService(Context.CAMERA_SERVICE) as? CameraManager
      ?: return
    try {
      camera.registerTorchCallback(torchCallback, mainHandler)
      torchWatching = true
    } catch (_: Exception) {
      torchWatching = false
    }
  }

  private fun flashCameraId(camera: CameraManager): String? {
    return try {
      val ids = camera.cameraIdList
      ids.firstOrNull { id ->
        val chars = camera.getCameraCharacteristics(id)
        val flash = chars.get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
        val facing = chars.get(CameraCharacteristics.LENS_FACING)
        flash && facing == CameraCharacteristics.LENS_FACING_BACK
      } ?: ids.firstOrNull { id ->
        camera
          .getCameraCharacteristics(id)
          .get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
      }
    } catch (_: Exception) {
      null
    }
  }

  private fun setTorch(context: Context, on: Boolean): Pair<Boolean, String> {
    val camera =
      context.getSystemService(Context.CAMERA_SERVICE) as? CameraManager
        ?: return false to "camera unavailable"
    val id = flashCameraId(camera) ?: return false to "no flash unit"
    return try {
      ensureTorchWatch(context)
      camera.setTorchMode(id, on)
      torchOn = on
      true to "ok"
    } catch (_: Exception) {
      false to "torch failed"
    }
  }

  private fun setDnd(context: Context, on: Boolean): Pair<Boolean, String> {
    if (!isNotificationPolicyGranted(context)) {
      return false to "notification policy access needed"
    }
    val nm =
      context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        ?: return false to "notification manager unavailable"
    return try {
      nm.setInterruptionFilter(
        if (on) {
          NotificationManager.INTERRUPTION_FILTER_NONE
        } else {
          NotificationManager.INTERRUPTION_FILTER_ALL
        },
      )
      true to "ok"
    } catch (_: Exception) {
      false to "dnd failed"
    }
  }

  private fun setRinger(context: Context, mode: Int): Pair<Boolean, String> {
    if (!isNotificationPolicyGranted(context)) {
      return false to "notification policy access needed"
    }
    val audio =
      context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        ?: return false to "audio unavailable"
    return try {
      audio.ringerMode = mode
      true to "ok"
    } catch (_: Exception) {
      false to "ringer failed"
    }
  }

  private fun adjustVolume(context: Context, direction: Int): Pair<Boolean, String> {
    val audio =
      context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        ?: return false to "audio unavailable"
    return try {
      audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, direction, 0)
      true to "ok"
    } catch (_: Exception) {
      false to "volume failed"
    }
  }

  private fun setVolume(context: Context, percent: Double?): Pair<Boolean, String> {
    val clean = clampPercent(percent) ?: return false to "percent required"
    val audio =
      context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        ?: return false to "audio unavailable"
    val max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
    if (max <= 0) return false to "volume unavailable"
    val level = ((clean * max) / 100f).toInt().coerceIn(0, max)
    return try {
      audio.setStreamVolume(AudioManager.STREAM_MUSIC, level, 0)
      true to "ok"
    } catch (_: Exception) {
      false to "volume failed"
    }
  }

  private fun setBrightness(context: Context, percent: Double?): Pair<Boolean, String> {
    val clean = clampPercent(percent) ?: return false to "percent required"
    if (!canWriteSettings(context)) {
      return false to "modify system settings needed"
    }
    val value = ((clean * 254) / 100 + 1).coerceIn(1, 255)
    return try {
      Settings.System.putInt(
        context.contentResolver,
        Settings.System.SCREEN_BRIGHTNESS_MODE,
        Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL,
      )
      Settings.System.putInt(
        context.contentResolver,
        Settings.System.SCREEN_BRIGHTNESS,
        value,
      )
      true to "ok"
    } catch (_: Exception) {
      false to "brightness failed"
    }
  }

  private fun clampPercent(percent: Double?): Int? {
    if (percent == null || !percent.isFinite()) return null
    val rounded = kotlin.math.round(percent).toInt()
    if (rounded < 0 || rounded > 100) return null
    return rounded
  }
}
