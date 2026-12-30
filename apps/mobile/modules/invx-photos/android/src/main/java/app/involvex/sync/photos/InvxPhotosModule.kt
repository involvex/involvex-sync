package app.involvex.sync.photos

import android.Manifest
import android.content.ContentUris
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileOutputStream

class InvxPhotosModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("InvxPhotos")

    AsyncFunction("permissionState") {
      permissionState()
    }

    AsyncFunction("listPhotos") { albumId: String?, offset: Int, limit: Int, sinceMs: Double ->
      listPhotos(albumId, offset, limit, sinceMs.toLong())
    }

    AsyncFunction("exportPhoto") { photoId: String, thumb: Boolean ->
      exportPhoto(photoId, thumb)
    }
  }

  private fun context() =
    appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun permissionState(): Map<String, Any?> {
    val ctx = context()
    val full =
      if (Build.VERSION.SDK_INT >= 33) {
        ctx.checkSelfPermission(Manifest.permission.READ_MEDIA_IMAGES) ==
          PackageManager.PERMISSION_GRANTED
      } else {
        ctx.checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE) ==
          PackageManager.PERMISSION_GRANTED
      }
    val partial =
      Build.VERSION.SDK_INT >= 34 &&
        ctx.checkSelfPermission(Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED) ==
          PackageManager.PERMISSION_GRANTED
    return mapOf(
      "granted" to (full || partial),
      "partial" to (partial && !full),
      "denied" to !(full || partial),
    )
  }

  private fun listPhotos(
    albumId: String?,
    offset: Int,
    limit: Int,
    sinceMs: Long,
  ): Map<String, Any?> {
    val state = permissionState()
    if (state["granted"] != true) {
      return mapOf(
        "albums" to emptyList<Map<String, Any?>>(),
        "photos" to emptyList<Map<String, Any?>>(),
        "total" to 0,
        "denied" to true,
        "partial" to false,
      )
    }
    val resolver = context().contentResolver
    val projection =
      arrayOf(
        MediaStore.Images.Media._ID,
        MediaStore.Images.Media.DISPLAY_NAME,
        MediaStore.Images.Media.MIME_TYPE,
        MediaStore.Images.Media.SIZE,
        MediaStore.Images.Media.DATE_TAKEN,
        MediaStore.Images.Media.DATE_MODIFIED,
        MediaStore.Images.Media.BUCKET_ID,
        MediaStore.Images.Media.BUCKET_DISPLAY_NAME,
        MediaStore.Images.Media.WIDTH,
        MediaStore.Images.Media.HEIGHT,
      )
    val selection = StringBuilder()
    val args = mutableListOf<String>()
    val cleanAlbum = albumId?.trim().orEmpty()
    if (cleanAlbum.isNotEmpty() && cleanAlbum.all { it.isDigit() }) {
      selection.append("${MediaStore.Images.Media.BUCKET_ID}=?")
      args.add(cleanAlbum)
    }
    if (sinceMs > 0) {
      if (selection.isNotEmpty()) selection.append(" AND ")
      selection.append(
        "(${MediaStore.Images.Media.DATE_TAKEN}>=? OR (${MediaStore.Images.Media.DATE_TAKEN}=0 AND ${MediaStore.Images.Media.DATE_MODIFIED}>=?))",
      )
      args.add(sinceMs.toString())
      args.add((sinceMs / 1000L).toString())
    }
    val photos = mutableListOf<Map<String, Any?>>()
    val albums = LinkedHashMap<String, MutableMap<String, Any?>>()
    var total = 0
    val start = offset.coerceAtLeast(0)
    val cap = limit.coerceIn(1, 20)
    resolver
      .query(
        MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
        projection,
        if (selection.isEmpty()) null else selection.toString(),
        if (args.isEmpty()) null else args.toTypedArray(),
        "${MediaStore.Images.Media.DATE_TAKEN} DESC, ${MediaStore.Images.Media._ID} DESC",
      )?.use { cursor ->
        val idCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media._ID)
        val nameCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.DISPLAY_NAME)
        val mimeCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.MIME_TYPE)
        val sizeCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.SIZE)
        val takenCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.DATE_TAKEN)
        val modifiedCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.DATE_MODIFIED)
        val bucketCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.BUCKET_ID)
        val bucketNameCol =
          cursor.getColumnIndexOrThrow(MediaStore.Images.Media.BUCKET_DISPLAY_NAME)
        val widthCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.WIDTH)
        val heightCol = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.HEIGHT)
        while (cursor.moveToNext()) {
          val bucketId = cursor.getLong(bucketCol).toString()
          val bucketName =
            cursor.getString(bucketNameCol)?.trim().orEmpty().ifEmpty { "Album" }
          val album = albums.getOrPut(bucketId) {
            mutableMapOf("id" to bucketId, "name" to bucketName, "count" to 0)
          }
          album["count"] = ((album["count"] as? Int) ?: 0) + 1
          if (total >= start && photos.size < cap) {
            val taken = cursor.getLong(takenCol)
            val modified = cursor.getLong(modifiedCol) * 1000L
            photos.add(
              mapOf(
                "id" to cursor.getLong(idCol).toString(),
                "name" to (cursor.getString(nameCol)?.trim().orEmpty().ifEmpty { "photo.jpg" }),
                "mimeType" to (cursor.getString(mimeCol)?.trim().orEmpty().ifEmpty { "image/jpeg" }),
                "size" to cursor.getLong(sizeCol).coerceAtLeast(0L),
                "takenAt" to if (taken > 0) taken else modified,
                "albumId" to bucketId,
                "width" to cursor.getInt(widthCol),
                "height" to cursor.getInt(heightCol),
              ),
            )
          }
          total += 1
        }
      }
    return mapOf(
      "albums" to albums.values.take(24),
      "photos" to photos,
      "total" to total,
      "denied" to false,
      "partial" to (state["partial"] == true),
    )
  }

  private fun exportPhoto(photoId: String, thumb: Boolean): Map<String, Any?> {
    val state = permissionState()
    if (state["granted"] != true) {
      return mapOf("ok" to false, "error" to "photos permission denied")
    }
    val id = photoId.trim()
    if (id.isEmpty() || !id.all { it.isDigit() }) {
      return mapOf("ok" to false, "error" to "bad photo id")
    }
    val uri =
      ContentUris.withAppendedId(
        MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
        id.toLong(),
      )
    val meta = readMeta(uri) ?: return mapOf("ok" to false, "error" to "photo gone")
    val dir = File(context().cacheDir, "invx-photos")
    if (!dir.exists() && !dir.mkdirs()) {
      return mapOf("ok" to false, "error" to "cache unavailable")
    }
    return try {
      if (thumb) writeThumb(uri, dir, id, meta)
      else writeOriginal(uri, dir, id, meta)
    } catch (e: Exception) {
      mapOf("ok" to false, "error" to (e.message ?: "export failed"))
    }
  }

  private fun readMeta(uri: Uri): Map<String, String>? {
    context()
      .contentResolver
      .query(
        uri,
        arrayOf(
          MediaStore.Images.Media.DISPLAY_NAME,
          MediaStore.Images.Media.MIME_TYPE,
          MediaStore.Images.Media.DATE_TAKEN,
          MediaStore.Images.Media.DATE_MODIFIED,
        ),
        null,
        null,
        null,
      )?.use { cursor ->
        if (!cursor.moveToFirst()) return null
        val taken = cursor.getLong(2)
        val modified = cursor.getLong(3) * 1000L
        return mapOf(
          "name" to (cursor.getString(0)?.trim().orEmpty().ifEmpty { "photo.jpg" }),
          "mimeType" to (cursor.getString(1)?.trim().orEmpty().ifEmpty { "image/jpeg" }),
          "takenAt" to (if (taken > 0) taken else modified).toString(),
        )
      }
    return null
  }

  private fun writeOriginal(
    uri: Uri,
    dir: File,
    id: String,
    meta: Map<String, String>,
  ): Map<String, Any?> {
    val out = File(dir, "full-$id")
    context().contentResolver.openInputStream(uri)?.use { input ->
      FileOutputStream(out).use { output ->
        val buf = ByteArray(64 * 1024)
        var total = 0L
        while (true) {
          val n = input.read(buf)
          if (n <= 0) break
          total += n
          if (total > 100L * 1024L * 1024L) {
            out.delete()
            return mapOf("ok" to false, "error" to "photo exceeds 100 MiB")
          }
          output.write(buf, 0, n)
        }
      }
    } ?: return mapOf("ok" to false, "error" to "photo unreadable")
    return mapOf(
      "ok" to true,
      "path" to out.absolutePath,
      "name" to meta["name"],
      "mimeType" to meta["mimeType"],
      "size" to out.length(),
      "takenAt" to (meta["takenAt"]?.toLongOrNull() ?: 0L),
    )
  }

  private fun writeThumb(
    uri: Uri,
    dir: File,
    id: String,
    meta: Map<String, String>,
  ): Map<String, Any?> {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    context().contentResolver.openInputStream(uri)?.use {
      BitmapFactory.decodeStream(it, null, bounds)
    }
    var sample = 1
    val maxEdge = maxOf(bounds.outWidth, bounds.outHeight).coerceAtLeast(1)
    while (maxEdge / sample > 256) sample *= 2
    val opts = BitmapFactory.Options().apply { inSampleSize = sample }
    val bitmap =
      context().contentResolver.openInputStream(uri)?.use {
        BitmapFactory.decodeStream(it, null, opts)
      } ?: return mapOf("ok" to false, "error" to "thumbnail failed")
    val scaled = scaleToEdge(bitmap, 256)
    if (scaled !== bitmap) bitmap.recycle()
    val out = File(dir, "thumb-$id.jpg")
    FileOutputStream(out).use { output ->
      scaled.compress(Bitmap.CompressFormat.JPEG, 70, output)
    }
    scaled.recycle()
    if (out.length() > 256L * 1024L) {
      out.delete()
      return mapOf("ok" to false, "error" to "thumbnail too large")
    }
    return mapOf(
      "ok" to true,
      "path" to out.absolutePath,
      "name" to "$id.jpg",
      "mimeType" to "image/jpeg",
      "size" to out.length(),
      "takenAt" to (meta["takenAt"]?.toLongOrNull() ?: 0L),
    )
  }

  private fun scaleToEdge(bitmap: Bitmap, edge: Int): Bitmap {
    val longest = maxOf(bitmap.width, bitmap.height)
    if (longest <= edge) return bitmap
    val scale = edge.toFloat() / longest.toFloat()
    val w = (bitmap.width * scale).toInt().coerceAtLeast(1)
    val h = (bitmap.height * scale).toInt().coerceAtLeast(1)
    return Bitmap.createScaledBitmap(bitmap, w, h, true)
  }
}
