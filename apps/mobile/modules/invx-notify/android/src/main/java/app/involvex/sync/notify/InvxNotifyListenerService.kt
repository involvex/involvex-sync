package app.involvex.sync.notify

import android.app.Notification
import android.app.PendingIntent
import android.app.RemoteInput
import android.content.Intent
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

class InvxNotifyListenerService : NotificationListenerService() {
  private val recentKeys = LinkedHashMap<String, Long>()

  override fun onListenerConnected() {
    super.onListenerConnected()
    InvxNotifyBridge.listener = this
  }

  override fun onListenerDisconnected() {
    if (InvxNotifyBridge.listener === this) {
      InvxNotifyBridge.listener = null
    }
    super.onListenerDisconnected()
  }

  override fun onDestroy() {
    if (InvxNotifyBridge.listener === this) {
      InvxNotifyBridge.listener = null
    }
    super.onDestroy()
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

    InvxNotifyBridge.onNotification?.invoke(
      mapOf(
        "title" to title.ifEmpty { sbn.packageName },
        "body" to body,
        "packageName" to sbn.packageName,
        "when" to (sbn.notification.`when`.takeIf { it > 0 } ?: now),
        "notificationKey" to notificationKey,
        "canReply" to canReply,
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
  }
}
