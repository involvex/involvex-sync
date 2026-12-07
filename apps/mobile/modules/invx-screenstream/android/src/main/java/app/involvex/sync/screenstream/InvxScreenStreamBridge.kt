package app.involvex.sync.screenstream

/**
 * Shared state between the Expo module, consent activity, foreground service,
 * capture pipeline and HTTP server.
 */
object InvxScreenStreamBridge {
  const val DEFAULT_PORT = 17393
  const val DEFAULT_MAX_EDGE = 1280
  const val DEFAULT_JPEG_QUALITY = 60
  const val DEFAULT_FPS = 10
  const val COOKIE_NAME = "invx_screenstream_access"

  @Volatile var listening: Boolean = false
  @Volatile var capturing: Boolean = false
  @Volatile var port: Int = DEFAULT_PORT
  @Volatile var pin: String = ""
  @Volatile var accessToken: String = ""
  @Volatile var pinEnabled: Boolean = true
  @Volatile var maxEdge: Int = DEFAULT_MAX_EDGE
  @Volatile var jpegQuality: Int = DEFAULT_JPEG_QUALITY
  @Volatile var fps: Int = DEFAULT_FPS

  @Volatile var urls: List<String> = emptyList()
  @Volatile var latestJpeg: ByteArray? = null
  @Volatile var latestJpegVersion: Long = 0L

  @Volatile var wrongPinAttempts: Int = 0
  @Volatile var pinBlockedUntilMs: Long = 0L

  @Volatile var onStatus: ((Map<String, Any?>) -> Unit)? = null
  @Volatile var onStopped: ((String) -> Unit)? = null

  private val jpegLock = Any()
  private val waiters = mutableListOf<() -> Unit>()

  fun publishJpeg(bytes: ByteArray) {
    synchronized(jpegLock) {
      latestJpeg = bytes
      latestJpegVersion += 1
      val copy = waiters.toList()
      waiters.clear()
      copy
    }.forEach { it.invoke() }
  }

  /** Wait until a newer frame than [afterVersion] arrives, or [timeoutMs] elapses. */
  fun awaitJpegNewerThan(afterVersion: Long, timeoutMs: Long): Pair<ByteArray, Long>? {
    val deadline = System.currentTimeMillis() + timeoutMs
    while (true) {
      val snap: Pair<ByteArray, Long>?
      val signal = Object()
      var notified = false
      synchronized(jpegLock) {
        val jpeg = latestJpeg
        val ver = latestJpegVersion
        if (jpeg != null && ver > afterVersion) {
          snap = jpeg to ver
        } else {
          snap = null
          waiters.add {
            synchronized(signal) {
              notified = true
              signal.notifyAll()
            }
          }
        }
      }
      if (snap != null) return snap
      val remaining = deadline - System.currentTimeMillis()
      if (remaining <= 0) {
        synchronized(jpegLock) {
          val jpeg = latestJpeg
          val ver = latestJpegVersion
          return if (jpeg != null) jpeg to ver else null
        }
      }
      synchronized(signal) {
        if (!notified) {
          try {
            signal.wait(remaining.coerceAtMost(250))
          } catch (_: InterruptedException) {
            Thread.currentThread().interrupt()
            return null
          }
        }
      }
    }
  }

  fun clearJpeg() {
    synchronized(jpegLock) {
      latestJpeg = null
      latestJpegVersion = 0L
      waiters.clear()
    }
  }

  fun statusMap(): Map<String, Any?> =
    mapOf(
      "listening" to listening,
      "capturing" to capturing,
      "port" to port,
      "pin" to pin,
      "pinEnabled" to pinEnabled,
      "accessToken" to accessToken,
      "urls" to urls,
      "maxEdge" to maxEdge,
      "jpegQuality" to jpegQuality,
      "fps" to fps,
    )

  fun emitStatus() {
    onStatus?.invoke(statusMap())
  }

  fun resetPinGate() {
    wrongPinAttempts = 0
    pinBlockedUntilMs = 0L
  }

  fun recordWrongPin(): Long {
    wrongPinAttempts += 1
    if (wrongPinAttempts >= 5) {
      val blockMs = (30_000L * (1 shl (wrongPinAttempts - 5).coerceAtMost(3)))
      pinBlockedUntilMs = System.currentTimeMillis() + blockMs
      return blockMs
    }
    return 0L
  }

  fun isPinBlocked(): Boolean = System.currentTimeMillis() < pinBlockedUntilMs

  fun pinBlockRemainingMs(): Long =
    (pinBlockedUntilMs - System.currentTimeMillis()).coerceAtLeast(0)
}
