package app.involvex.sync.screenstream

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.Image
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Handler
import android.os.HandlerThread
import android.util.DisplayMetrics
import android.util.Log
import android.view.WindowManager
import java.io.ByteArrayOutputStream

/**
 * MediaProjection → VirtualDisplay → ImageReader → scaled JPEG into the bridge.
 */
class InvxScreenStreamCapture(
  private val context: Context,
  private val resultCode: Int,
  private val resultData: Intent,
) {
  private var projection: MediaProjection? = null
  private var virtualDisplay: VirtualDisplay? = null
  private var imageReader: ImageReader? = null
  private var thread: HandlerThread? = null
  private var handler: Handler? = null
  private var lastEmitMs = 0L
  private var width = 0
  private var height = 0
  private var densityDpi = 160

  fun start() {
    val mgr =
      context.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
    val proj = mgr.getMediaProjection(resultCode, resultData)
      ?: throw IllegalStateException("MediaProjection unavailable")
    projection = proj
    proj.registerCallback(
      object : MediaProjection.Callback() {
        override fun onStop() {
          Log.i(TAG, "projection stopped by system")
          InvxScreenStreamBridge.onStopped?.invoke("projection_stopped")
        }
      },
      null,
    )

    val metrics = DisplayMetrics()
    val wm = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    @Suppress("DEPRECATION")
    wm.defaultDisplay.getRealMetrics(metrics)
    width = metrics.widthPixels
    height = metrics.heightPixels
    densityDpi = metrics.densityDpi

    val ht = HandlerThread("invx-screenstream-capture").also { it.start() }
    thread = ht
    handler = Handler(ht.looper)

    val reader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2)
    imageReader = reader
    reader.setOnImageAvailableListener({ r -> onImage(r) }, handler)

    virtualDisplay =
      proj.createVirtualDisplay(
        "invx-screenstream",
        width,
        height,
        densityDpi,
        DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
        reader.surface,
        null,
        handler,
      )
    InvxScreenStreamBridge.capturing = true
    InvxScreenStreamBridge.emitStatus()
  }

  private fun onImage(reader: ImageReader) {
    var image: Image? = null
    try {
      image = reader.acquireLatestImage() ?: return
      val now = System.currentTimeMillis()
      val minInterval = (1000L / InvxScreenStreamBridge.fps.coerceIn(1, 30))
      if (now - lastEmitMs < minInterval) return
      lastEmitMs = now

      val plane = image.planes[0]
      val buffer = plane.buffer
      val pixelStride = plane.pixelStride
      val rowStride = plane.rowStride
      val rowPadding = rowStride - pixelStride * width
      val bitmap =
        Bitmap.createBitmap(
          width + rowPadding / pixelStride,
          height,
          Bitmap.Config.ARGB_8888,
        )
      bitmap.copyPixelsFromBuffer(buffer)
      val cropped =
        if (bitmap.width != width || bitmap.height != height) {
          Bitmap.createBitmap(bitmap, 0, 0, width, height).also {
            if (it !== bitmap) bitmap.recycle()
          }
        } else {
          bitmap
        }

      val maxEdge = InvxScreenStreamBridge.maxEdge.coerceIn(320, 2560)
      val scale =
        minOf(1f, maxEdge.toFloat() / maxOf(cropped.width, cropped.height))
      val outW = (cropped.width * scale).toInt().coerceAtLeast(1)
      val outH = (cropped.height * scale).toInt().coerceAtLeast(1)
      val scaled =
        if (outW != cropped.width || outH != cropped.height) {
          Bitmap.createScaledBitmap(cropped, outW, outH, true).also {
            if (it !== cropped) cropped.recycle()
          }
        } else {
          cropped
        }

      val quality = InvxScreenStreamBridge.jpegQuality.coerceIn(20, 95)
      val stream = ByteArrayOutputStream()
      scaled.compress(Bitmap.CompressFormat.JPEG, quality, stream)
      scaled.recycle()
      InvxScreenStreamBridge.publishJpeg(stream.toByteArray())
    } catch (e: Exception) {
      Log.w(TAG, "frame encode failed: ${e.message}")
    } finally {
      image?.close()
    }
  }

  fun stop() {
    InvxScreenStreamBridge.capturing = false
    try {
      virtualDisplay?.release()
    } catch (_: Exception) {
    }
    virtualDisplay = null
    try {
      imageReader?.close()
    } catch (_: Exception) {
    }
    imageReader = null
    try {
      projection?.stop()
    } catch (_: Exception) {
    }
    projection = null
    try {
      thread?.quitSafely()
    } catch (_: Exception) {
    }
    thread = null
    handler = null
    InvxScreenStreamBridge.clearJpeg()
    InvxScreenStreamBridge.emitStatus()
  }

  companion object {
    private const val TAG = "InvxScreenStreamCapture"
  }
}
