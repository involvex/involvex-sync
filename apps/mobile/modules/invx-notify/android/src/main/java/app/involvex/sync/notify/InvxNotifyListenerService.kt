package app.involvex.sync.notify

import android.app.Notification
import android.app.PendingIntent
import android.app.RemoteInput
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

class InvxNotifyListenerService : NotificationListenerService() {
  private val recentKeys = LinkedHashMap<String, Long>()
  private val mainHandler = Handler(Looper.getMainLooper())
  private var mediaManager: MediaSessionManager? = null
  private var watchingMedia = false
  private val controllerCallbacks =
    mutableMapOf<MediaController, MediaController.Callback>()

  private val sessionsChangedListener =
    MediaSessionManager.OnActiveSessionsChangedListener { controllers ->
      bindControllers(controllers ?: emptyList())
      publishMediaState()
    }

  override fun onListenerConnected() {
    super.onListenerConnected()
    InvxNotifyBridge.listener = this
    syncMediaWatch()
  }

  override fun onListenerDisconnected() {
    stopMediaWatch()
    if (InvxNotifyBridge.listener === this) {
      InvxNotifyBridge.listener = null
    }
    super.onListenerDisconnected()
  }

  override fun onDestroy() {
    stopMediaWatch()
    if (InvxNotifyBridge.listener === this) {
      InvxNotifyBridge.listener = null
    }
    super.onDestroy()
  }

  fun syncMediaWatch() {
    if (InvxNotifyBridge.isMediaEnabled(applicationContext)) {
      startMediaWatch()
    } else {
      stopMediaWatch()
    }
  }

  fun currentMediaState(): Map<String, Any?> {
    return snapshotMediaState()
  }

  fun applyMediaControl(action: String): Pair<Boolean, String> {
    if (!InvxNotifyBridge.isMediaEnabled(applicationContext)) {
      return false to "media control disabled"
    }
    return when (action) {
      "volume_up" -> adjustVolume(AudioManager.ADJUST_RAISE)
      "volume_down" -> adjustVolume(AudioManager.ADJUST_LOWER)
      "play", "pause", "play_pause", "next", "prev" -> dispatchTransport(action)
      else -> false to "unknown action"
    }
  }

  private fun startMediaWatch() {
    if (watchingMedia) {
      publishMediaState()
      return
    }
    val manager =
      getSystemService(Context.MEDIA_SESSION_SERVICE) as? MediaSessionManager
        ?: return
    val component = ComponentName(this, InvxNotifyListenerService::class.java)
    try {
      manager.addOnActiveSessionsChangedListener(
        sessionsChangedListener,
        component,
        mainHandler,
      )
      mediaManager = manager
      watchingMedia = true
      bindControllers(manager.getActiveSessions(component))
      publishMediaState()
    } catch (_: SecurityException) {
      watchingMedia = false
    }
  }

  private fun stopMediaWatch() {
    if (!watchingMedia && controllerCallbacks.isEmpty()) return
    try {
      mediaManager?.removeOnActiveSessionsChangedListener(sessionsChangedListener)
    } catch (_: Exception) {
      /* ignore */
    }
    unbindControllers()
    mediaManager = null
    watchingMedia = false
  }

  private fun bindControllers(controllers: List<MediaController>) {
    unbindControllers()
    for (controller in controllers) {
      val callback =
        object : MediaController.Callback() {
          override fun onMetadataChanged(metadata: MediaMetadata?) {
            publishMediaState()
          }

          override fun onPlaybackStateChanged(state: PlaybackState?) {
            publishMediaState()
          }

          override fun onSessionDestroyed() {
            publishMediaState()
          }
        }
      try {
        controller.registerCallback(callback, mainHandler)
        controllerCallbacks[controller] = callback
      } catch (_: Exception) {
        /* ignore a single dead session */
      }
    }
  }

  private fun unbindControllers() {
    for ((controller, callback) in controllerCallbacks) {
      try {
        controller.unregisterCallback(callback)
      } catch (_: Exception) {
        /* ignore */
      }
    }
    controllerCallbacks.clear()
  }

  private fun publishMediaState() {
    if (!InvxNotifyBridge.isMediaEnabled(applicationContext)) return
    InvxNotifyBridge.onMediaState?.invoke(snapshotMediaState())
  }

  private fun snapshotMediaState(): Map<String, Any?> {
    val controller = pickController()
    val metadata = controller?.metadata
    val playback = playbackName(controller?.playbackState?.state)
    val audio = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
    val max = audio?.getStreamMaxVolume(AudioManager.STREAM_MUSIC) ?: 0
    val current = audio?.getStreamVolume(AudioManager.STREAM_MUSIC) ?: 0
    val volumePercent =
      if (max > 0) ((current * 100f) / max).toInt().coerceIn(0, 100) else null
    return mapOf(
      "title" to metadataText(metadata, MediaMetadata.METADATA_KEY_TITLE),
      "artist" to metadataText(metadata, MediaMetadata.METADATA_KEY_ARTIST),
      "album" to metadataText(metadata, MediaMetadata.METADATA_KEY_ALBUM),
      "playback" to playback,
      "packageName" to (controller?.packageName ?: ""),
      "volumePercent" to volumePercent,
      "ts" to System.currentTimeMillis(),
    )
  }

  private fun pickController(): MediaController? {
    val controllers = controllerCallbacks.keys.toList()
    if (controllers.isEmpty()) {
      val manager = mediaManager ?: return null
      return try {
        manager
          .getActiveSessions(
            ComponentName(this, InvxNotifyListenerService::class.java),
          ).firstOrNull { isPlaying(it) }
          ?: manager
            .getActiveSessions(
              ComponentName(this, InvxNotifyListenerService::class.java),
            ).firstOrNull()
      } catch (_: SecurityException) {
        null
      }
    }
    return controllers.firstOrNull { isPlaying(it) } ?: controllers.firstOrNull()
  }

  private fun isPlaying(controller: MediaController): Boolean {
    return controller.playbackState?.state == PlaybackState.STATE_PLAYING
  }

  private fun dispatchTransport(action: String): Pair<Boolean, String> {
    val controller = pickController() ?: return false to "no active session"
    val controls = controller.transportControls
    return try {
      when (action) {
        "play" -> controls.play()
        "pause" -> controls.pause()
        "play_pause" -> {
          if (isPlaying(controller)) controls.pause() else controls.play()
        }
        "next" -> controls.skipToNext()
        "prev" -> controls.skipToPrevious()
        else -> return false to "unknown action"
      }
      true to "ok"
    } catch (_: Exception) {
      false to "transport failed"
    }
  }

  private fun adjustVolume(direction: Int): Pair<Boolean, String> {
    val audio =
      getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        ?: return false to "audio unavailable"
    return try {
      audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, direction, 0)
      publishMediaState()
      true to "ok"
    } catch (_: Exception) {
      false to "volume failed"
    }
  }

  companion object {
    fun findReplyAction(notification: Notification): Notification.Action? {
      notification.actions?.forEach { action ->
        if (hasFreeFormReply(action)) return action
      }
      val wearable = Notification.WearableExtender(notification)
      wearable.actions.forEach { action ->
        if (hasFreeFormReply(action)) return action
      }
      return null
    }

    private fun hasFreeFormReply(action: Notification.Action): Boolean {
      val inputs = action.remoteInputs ?: return false
      return inputs.any { it.allowFreeFormInput }
    }

    /**
     * Non-reply actions with their original [Notification.actions] index,
     * capped at three. Reply actions stay on the RemoteInput path.
     */
    fun collectMirrorActions(notification: Notification): List<Map<String, Any?>> {
      val actions = notification.actions ?: return emptyList()
      val out = mutableListOf<Map<String, Any?>>()
      for (index in actions.indices) {
        if (out.size >= 3) break
        val action = actions[index]
        if (hasFreeFormReply(action)) continue
        val label = action.title?.toString()?.trim().orEmpty()
        if (label.isEmpty()) continue
        out.add(
          mapOf(
            "index" to index,
            "label" to label.take(40),
          ),
        )
      }
      return out
    }

    private fun metadataText(metadata: MediaMetadata?, key: String): String {
      return metadata?.getString(key)?.trim().orEmpty()
    }

    private fun playbackName(state: Int?): String {
      return when (state) {
        PlaybackState.STATE_PLAYING,
        PlaybackState.STATE_BUFFERING,
        PlaybackState.STATE_CONNECTING,
        -> "playing"
        PlaybackState.STATE_PAUSED -> "paused"
        PlaybackState.STATE_STOPPED,
        PlaybackState.STATE_NONE,
        null,
        -> if (state == null) "none" else "stopped"
        else -> "paused"
      }
    }
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return
    if (!InvxNotifyBridge.isMirrorEnabled(applicationContext)) return
    if (sbn.packageName == InvxNotifyBridge.OWN_PACKAGE) return
    if (sbn.isOngoing) return

    val extras = sbn.notification.extras ?: return
    val title =
      extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
    val text =
      extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
    val big =
      extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim().orEmpty()
    val body = when {
      big.isNotEmpty() -> big
      text.isNotEmpty() -> text
      else -> ""
    }
    if (title.isEmpty() && body.isEmpty()) return

    val key = "${sbn.packageName}:${sbn.id}:$title:$body"
    val now = System.currentTimeMillis()
    synchronized(recentKeys) {
      if (recentKeys.containsKey(key) && now - (recentKeys[key] ?: 0) < 2_000) {
        return
      }
      recentKeys[key] = now
      while (recentKeys.size > 64) {
        val first = recentKeys.keys.firstOrNull() ?: break
        recentKeys.remove(first)
      }
    }

    val notificationKey = sbn.key
    val canReply = findReplyAction(sbn.notification) != null && !notificationKey.isNullOrBlank()
    val actions =
      if (!notificationKey.isNullOrBlank()) {
        collectMirrorActions(sbn.notification)
      } else {
        emptyList()
      }

    InvxNotifyBridge.onNotification?.invoke(
      mapOf(
        "title" to title.ifEmpty { sbn.packageName },
        "body" to body,
        "packageName" to sbn.packageName,
        "when" to (sbn.notification.`when`.takeIf { it > 0 } ?: now),
        "notificationKey" to notificationKey,
        "canReply" to canReply,
        "actions" to actions,
      ),
    )
  }

  override fun onNotificationRemoved(sbn: StatusBarNotification?) {
    if (sbn == null) return
    if (!InvxNotifyBridge.isMirrorEnabled(applicationContext)) return
    if (sbn.packageName == InvxNotifyBridge.OWN_PACKAGE) return
    if (sbn.isOngoing) return
    val notificationKey = sbn.key
    if (notificationKey.isNullOrBlank()) return
    InvxNotifyBridge.onNotificationRemoved?.invoke(
      mapOf(
        "notificationKey" to notificationKey,
        "packageName" to sbn.packageName,
      ),
    )
  }

  fun replyToNotification(notificationKey: String, text: String): Pair<Boolean, String> {
    if (!InvxNotifyBridge.isMirrorEnabled(applicationContext)) {
      return false to "mirror disabled"
    }
    val trimmed = text.trim()
    if (trimmed.isEmpty()) return false to "empty reply"
    val sbn =
      try {
        activeNotifications?.firstOrNull { it.key == notificationKey }
      } catch (_: SecurityException) {
        null
      } ?: return false to "notification gone"
    val action = findReplyAction(sbn.notification) ?: return false to "no reply action"
    val remoteInputs = action.remoteInputs ?: return false to "no reply action"
    val intent = Intent()
    val results = Bundle()
    for (input in remoteInputs) {
      if (input.allowFreeFormInput) {
        results.putCharSequence(input.resultKey, trimmed)
      }
    }
    RemoteInput.addResultsToIntent(remoteInputs, intent, results)
    return try {
      action.actionIntent.send(applicationContext, 0, intent)
      true to "ok"
    } catch (_: PendingIntent.CanceledException) {
      false to "reply action expired"
    }
  }

  fun actOnNotification(
    notificationKey: String,
    actionIndex: Int,
    label: String,
  ): Pair<Boolean, String> {
    if (!InvxNotifyBridge.isMirrorEnabled(applicationContext)) {
      return false to "mirror disabled"
    }
    val trimmedLabel = label.trim()
    if (trimmedLabel.isEmpty()) return false to "empty action"
    val sbn =
      try {
        activeNotifications?.firstOrNull { it.key == notificationKey }
      } catch (_: SecurityException) {
        null
      } ?: return false to "notification gone"
    if (sbn.isOngoing) return false to "ongoing notification"
    val actions = sbn.notification.actions ?: return false to "action missing"
    if (actionIndex < 0 || actionIndex >= actions.size) {
      return false to "action missing"
    }
    val action = actions[actionIndex]
    if (hasFreeFormReply(action)) return false to "reply action"
    val currentLabel = action.title?.toString()?.trim().orEmpty()
    if (currentLabel.take(40) != trimmedLabel) return false to "action changed"
    val pending = action.actionIntent ?: return false to "action expired"
    return try {
      pending.send()
      true to "ok"
    } catch (_: PendingIntent.CanceledException) {
      false to "action expired"
    }
  }

  fun dismissNotification(notificationKey: String): Pair<Boolean, String> {
    if (!InvxNotifyBridge.isMirrorEnabled(applicationContext)) {
      return false to "mirror disabled"
    }
    val sbn =
      try {
        activeNotifications?.firstOrNull { it.key == notificationKey }
      } catch (_: SecurityException) {
        null
      } ?: return false to "notification gone"
    if (sbn.isOngoing) return false to "ongoing notification"
    return try {
      cancelNotification(notificationKey)
      true to "ok"
    } catch (_: Exception) {
      false to "dismiss failed"
    }
  }

}
