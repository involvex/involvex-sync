package app.involvex.sync.screenstream

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import java.security.SecureRandom

/**
 * mediaProjection foreground service hosting capture + LAN HTTP server.
 */
class InvxScreenStreamService : Service() {
  private var capture: InvxScreenStreamCapture? = null
  private var http: InvxScreenStreamHttpServer? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_STOP -> {
        stopEverything("user_stop")
        return START_NOT_STICKY
      }
      ACTION_START -> {
        val resultCode =
          intent.getIntExtra(EXTRA_RESULT_CODE, 0)
        val resultData =
          if (Build.VERSION.SDK_INT >= 33) {
            intent.getParcelableExtra(EXTRA_RESULT_DATA, Intent::class.java)
          } else {
            @Suppress("DEPRECATION")
            intent.getParcelableExtra(EXTRA_RESULT_DATA)
          }
        if (resultData == null) {
          Log.e(TAG, "missing MediaProjection result")
          stopSelf()
          return START_NOT_STICKY
        }
        startStreaming(resultCode, resultData, intent)
        return START_STICKY
      }
      else -> return START_NOT_STICKY
    }
  }

  private fun startStreaming(resultCode: Int, resultData: Intent, intent: Intent) {
    val port =
      intent.getIntExtra(EXTRA_PORT, InvxScreenStreamBridge.DEFAULT_PORT)
        .coerceIn(1024, 65535)
    InvxScreenStreamBridge.maxEdge =
      intent.getIntExtra(EXTRA_MAX_EDGE, InvxScreenStreamBridge.DEFAULT_MAX_EDGE)
        .coerceIn(320, 2560)
    InvxScreenStreamBridge.jpegQuality =
      intent.getIntExtra(EXTRA_JPEG_QUALITY, InvxScreenStreamBridge.DEFAULT_JPEG_QUALITY)
        .coerceIn(20, 95)
    InvxScreenStreamBridge.fps =
      intent.getIntExtra(EXTRA_FPS, InvxScreenStreamBridge.DEFAULT_FPS)
        .coerceIn(1, 30)
    InvxScreenStreamBridge.pinEnabled =
      intent.getBooleanExtra(EXTRA_PIN_ENABLED, true)
    InvxScreenStreamBridge.pin =
      intent.getStringExtra(EXTRA_PIN)?.takeIf { it.matches(Regex("\\d{6}")) }
        ?: randomPin()
    InvxScreenStreamBridge.accessToken = randomToken()
    InvxScreenStreamBridge.resetPinGate()
    InvxScreenStreamBridge.port = port

    ensureChannel()
    val stopIntent =
      Intent(this, InvxScreenStreamService::class.java).apply {
        action = ACTION_STOP
      }
    val stopPending =
      PendingIntent.getService(
        this,
        0,
        stopIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
    val notification: Notification =
      NotificationCompat.Builder(this, CHANNEL_ID)
        .setContentTitle("involvex screen stream")
        .setContentText("Streaming on port $port")
        .setSmallIcon(android.R.drawable.ic_menu_camera)
        .setOngoing(true)
        .addAction(0, "Stop", stopPending)
        .build()

    ServiceCompat.startForeground(
      this,
      NOTIFICATION_ID,
      notification,
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
      } else {
        0
      },
    )

    try {
      val server = InvxScreenStreamHttpServer(this, port)
      val urls = server.start()
      http = server
      InvxScreenStreamBridge.urls = urls

      val cap = InvxScreenStreamCapture(this, resultCode, resultData)
      cap.start()
      capture = cap

      InvxScreenStreamBridge.emitStatus()
      Log.i(TAG, "streaming at ${urls.joinToString()}")
    } catch (e: Exception) {
      Log.e(TAG, "start failed: ${e.message}", e)
      stopEverything("start_failed")
    }
  }

  private fun stopEverything(reason: String) {
    try {
      capture?.stop()
    } catch (_: Exception) {
    }
    capture = null
    try {
      http?.stop()
    } catch (_: Exception) {
    }
    http = null
    InvxScreenStreamBridge.listening = false
    InvxScreenStreamBridge.capturing = false
    InvxScreenStreamBridge.urls = emptyList()
    InvxScreenStreamBridge.clearJpeg()
    InvxScreenStreamBridge.emitStatus()
    InvxScreenStreamBridge.onStopped?.invoke(reason)
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  override fun onDestroy() {
    try {
      capture?.stop()
    } catch (_: Exception) {
    }
    try {
      http?.stop()
    } catch (_: Exception) {
    }
    InvxScreenStreamBridge.listening = false
    InvxScreenStreamBridge.capturing = false
    super.onDestroy()
  }

  private fun ensureChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = getSystemService(NotificationManager::class.java)
    val channel =
      NotificationChannel(
        CHANNEL_ID,
        "Screen stream",
        NotificationManager.IMPORTANCE_LOW,
      )
    manager.createNotificationChannel(channel)
  }

  companion object {
    private const val TAG = "InvxScreenStreamService"
    const val CHANNEL_ID = "invx_screenstream"
    const val NOTIFICATION_ID = 17393
    const val ACTION_START = "app.involvex.sync.screenstream.START"
    const val ACTION_STOP = "app.involvex.sync.screenstream.STOP"
    const val EXTRA_RESULT_CODE = "resultCode"
    const val EXTRA_RESULT_DATA = "resultData"
    const val EXTRA_PORT = "port"
    const val EXTRA_MAX_EDGE = "maxEdge"
    const val EXTRA_JPEG_QUALITY = "jpegQuality"
    const val EXTRA_FPS = "fps"
    const val EXTRA_PIN = "pin"
    const val EXTRA_PIN_ENABLED = "pinEnabled"

    private fun randomPin(): String {
      val n = SecureRandom().nextInt(1_000_000)
      return n.toString().padStart(6, '0')
    }

    private fun randomToken(): String {
      val bytes = ByteArray(24)
      SecureRandom().nextBytes(bytes)
      return bytes.joinToString("") { b -> "%02x".format(b) }
    }
  }
}
