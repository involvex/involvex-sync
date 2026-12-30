package app.involvex.sync.sms

import android.Manifest
import android.content.ContentUris
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Telephony
import android.telephony.SmsManager
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileOutputStream

class InvxSmsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("InvxSms")

    AsyncFunction("permissionState") {
      permissionState()
    }

    AsyncFunction("listThreads") { offset: Int, limit: Int ->
      listThreads(offset, limit)
    }

    AsyncFunction("listMessages") { threadId: String, offset: Int, limit: Int ->
      listMessages(threadId, offset, limit)
    }

    AsyncFunction("sendSms") { address: String, body: String ->
      sendSms(address, body)
    }

    AsyncFunction("latestIncoming") {
      latestIncoming()
    }

    AsyncFunction("listMmsParts") { messageId: String ->
      listMmsParts(messageId)
    }

    AsyncFunction("exportMmsPart") { messageId: String, partId: String ->
      exportMmsPart(messageId, partId)
    }
  }

  private fun context() =
    appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun permissionState(): Map<String, Any?> {
    val ctx = context()
    val read =
      ctx.checkSelfPermission(Manifest.permission.READ_SMS) ==
        PackageManager.PERMISSION_GRANTED
    val send =
      ctx.checkSelfPermission(Manifest.permission.SEND_SMS) ==
        PackageManager.PERMISSION_GRANTED
    return mapOf(
      "readGranted" to read,
      "sendGranted" to send,
      "denied" to !read,
    )
  }

  private fun listThreads(offset: Int, limit: Int): Map<String, Any?> {
    val state = permissionState()
    if (state["readGranted"] != true) {
      return mapOf(
        "threads" to emptyList<Map<String, Any?>>(),
        "total" to 0,
        "denied" to true,
      )
    }
    val resolver = context().contentResolver
    val rows = mutableListOf<Map<String, Any?>>()
    val seen = HashSet<String>()
    resolver.query(
      Telephony.Sms.CONTENT_URI,
      arrayOf(
        Telephony.Sms.THREAD_ID,
        Telephony.Sms.ADDRESS,
        Telephony.Sms.BODY,
        Telephony.Sms.DATE,
        Telephony.Sms.READ,
      ),
      null,
      null,
      "${Telephony.Sms.DATE} DESC",
    )?.use { cursor ->
      val threadIdx = cursor.getColumnIndex(Telephony.Sms.THREAD_ID)
      val addressIdx = cursor.getColumnIndex(Telephony.Sms.ADDRESS)
      val bodyIdx = cursor.getColumnIndex(Telephony.Sms.BODY)
      val dateIdx = cursor.getColumnIndex(Telephony.Sms.DATE)
      val readIdx = cursor.getColumnIndex(Telephony.Sms.READ)
      while (cursor.moveToNext()) {
        val threadId = if (threadIdx >= 0) cursor.getLong(threadIdx).toString() else ""
        if (threadId.isEmpty() || !seen.add(threadId)) continue
        val address = if (addressIdx >= 0) cursor.getString(addressIdx) ?: "" else ""
        if (address.isBlank()) continue
        val snippet = if (bodyIdx >= 0) (cursor.getString(bodyIdx) ?: "").take(120) else ""
        val date = if (dateIdx >= 0) cursor.getLong(dateIdx) else 0L
        val unread = if (readIdx >= 0 && cursor.getInt(readIdx) == 0) 1 else 0
        rows.add(
          mapOf(
            "id" to threadId,
            "address" to address,
            "snippet" to snippet,
            "date" to date.toDouble(),
            "unread" to unread,
            "kind" to "sms",
          ),
        )
      }
    }
    appendMmsThreads(rows, seen)
    rows.sortByDescending { (it["date"] as? Double) ?: 0.0 }
    val total = rows.size
    val start = offset.coerceAtLeast(0)
    val end = (start + limit.coerceIn(1, 8)).coerceAtMost(total)
    val page = if (start >= total) emptyList() else rows.subList(start, end)
    return mapOf(
      "threads" to page,
      "total" to total,
      "denied" to false,
    )
  }

  private fun appendMmsThreads(
    rows: MutableList<Map<String, Any?>>,
    seen: HashSet<String>,
  ) {
    val resolver = context().contentResolver
    resolver.query(
      Telephony.Mms.CONTENT_URI,
      arrayOf(
        Telephony.Mms.THREAD_ID,
        Telephony.Mms.DATE,
        Telephony.Mms.READ,
        Telephony.Mms._ID,
      ),
      null,
      null,
      "${Telephony.Mms.DATE} DESC",
    )?.use { cursor ->
      val threadIdx = cursor.getColumnIndex(Telephony.Mms.THREAD_ID)
      val dateIdx = cursor.getColumnIndex(Telephony.Mms.DATE)
      val readIdx = cursor.getColumnIndex(Telephony.Mms.READ)
      val idIdx = cursor.getColumnIndex(Telephony.Mms._ID)
      while (cursor.moveToNext()) {
        val threadId = if (threadIdx >= 0) cursor.getLong(threadIdx).toString() else ""
        if (threadId.isEmpty() || !seen.add(threadId)) continue
        val mmsId = if (idIdx >= 0) cursor.getLong(idIdx) else 0L
        val address = mmsAddress(mmsId)
        if (address.isBlank()) continue
        val dateSec = if (dateIdx >= 0) cursor.getLong(dateIdx) else 0L
        val unread = if (readIdx >= 0 && cursor.getInt(readIdx) == 0) 1 else 0
        rows.add(
          mapOf(
            "id" to threadId,
            "address" to address,
            "snippet" to mmsText(mmsId).take(120),
            "date" to (dateSec * 1000L).toDouble(),
            "unread" to unread,
            "kind" to "mms",
          ),
        )
      }
    }
  }

  private fun listMessages(
    threadId: String,
    offset: Int,
    limit: Int,
  ): Map<String, Any?> {
    val state = permissionState()
    if (state["readGranted"] != true) {
      return mapOf(
        "messages" to emptyList<Map<String, Any?>>(),
        "total" to 0,
        "denied" to true,
      )
    }
    if (!threadId.matches(Regex("^[0-9]+$"))) {
      return mapOf(
        "messages" to emptyList<Map<String, Any?>>(),
        "total" to 0,
        "denied" to false,
      )
    }
    val merged = mutableListOf<Map<String, Any?>>()
    merged.addAll(smsInThread(threadId))
    merged.addAll(mmsInThread(threadId))
    merged.sortByDescending { (it["date"] as? Double) ?: 0.0 }
    val total = merged.size
    val start = offset.coerceAtLeast(0)
    val end = (start + limit.coerceIn(1, 12)).coerceAtMost(total)
    val page = if (start >= total) emptyList() else merged.subList(start, end)
    return mapOf(
      "messages" to page,
      "total" to total,
      "denied" to false,
    )
  }

  private fun smsInThread(threadId: String): List<Map<String, Any?>> {
    val out = mutableListOf<Map<String, Any?>>()
    context().contentResolver.query(
      Telephony.Sms.CONTENT_URI,
      arrayOf(
        Telephony.Sms._ID,
        Telephony.Sms.THREAD_ID,
        Telephony.Sms.ADDRESS,
        Telephony.Sms.BODY,
        Telephony.Sms.DATE,
        Telephony.Sms.TYPE,
      ),
      "${Telephony.Sms.THREAD_ID}=?",
      arrayOf(threadId),
      "${Telephony.Sms.DATE} DESC",
    )?.use { cursor ->
      val idIdx = cursor.getColumnIndex(Telephony.Sms._ID)
      val threadIdx = cursor.getColumnIndex(Telephony.Sms.THREAD_ID)
      val addressIdx = cursor.getColumnIndex(Telephony.Sms.ADDRESS)
      val bodyIdx = cursor.getColumnIndex(Telephony.Sms.BODY)
      val dateIdx = cursor.getColumnIndex(Telephony.Sms.DATE)
      val typeIdx = cursor.getColumnIndex(Telephony.Sms.TYPE)
      while (cursor.moveToNext()) {
        val id = if (idIdx >= 0) cursor.getLong(idIdx).toString() else ""
        val address = if (addressIdx >= 0) cursor.getString(addressIdx) ?: "" else ""
        if (id.isEmpty() || address.isBlank()) continue
        val type = if (typeIdx >= 0) cursor.getInt(typeIdx) else Telephony.Sms.MESSAGE_TYPE_INBOX
        out.add(
          mapOf(
            "id" to id,
            "threadId" to (if (threadIdx >= 0) cursor.getLong(threadIdx).toString() else threadId),
            "address" to address,
            "body" to (if (bodyIdx >= 0) (cursor.getString(bodyIdx) ?: "").take(500) else ""),
            "date" to (if (dateIdx >= 0) cursor.getLong(dateIdx).toDouble() else 0.0),
            "direction" to if (type == Telephony.Sms.MESSAGE_TYPE_SENT) "out" else "in",
            "kind" to "sms",
          ),
        )
      }
    }
    return out
  }

  private fun mmsInThread(threadId: String): List<Map<String, Any?>> {
    val out = mutableListOf<Map<String, Any?>>()
    context().contentResolver.query(
      Telephony.Mms.CONTENT_URI,
      arrayOf(
        Telephony.Mms._ID,
        Telephony.Mms.THREAD_ID,
        Telephony.Mms.DATE,
        Telephony.Mms.MESSAGE_BOX,
      ),
      "${Telephony.Mms.THREAD_ID}=?",
      arrayOf(threadId),
      "${Telephony.Mms.DATE} DESC",
    )?.use { cursor ->
      val idIdx = cursor.getColumnIndex(Telephony.Mms._ID)
      val threadIdx = cursor.getColumnIndex(Telephony.Mms.THREAD_ID)
      val dateIdx = cursor.getColumnIndex(Telephony.Mms.DATE)
      val boxIdx = cursor.getColumnIndex(Telephony.Mms.MESSAGE_BOX)
      while (cursor.moveToNext()) {
        val mmsId = if (idIdx >= 0) cursor.getLong(idIdx) else 0L
        if (mmsId <= 0L) continue
        val address = mmsAddress(mmsId)
        if (address.isBlank()) continue
        val box = if (boxIdx >= 0) cursor.getInt(boxIdx) else Telephony.Mms.MESSAGE_BOX_INBOX
        val dateSec = if (dateIdx >= 0) cursor.getLong(dateIdx) else 0L
        out.add(
          mapOf(
            "id" to mmsId.toString(),
            "threadId" to (if (threadIdx >= 0) cursor.getLong(threadIdx).toString() else threadId),
            "address" to address,
            "body" to mmsText(mmsId).take(500),
            "date" to (dateSec * 1000L).toDouble(),
            "direction" to if (box == Telephony.Mms.MESSAGE_BOX_SENT) "out" else "in",
            "kind" to "mms",
            "attachmentCount" to mmsAttachmentCount(mmsId),
          ),
        )
      }
    }
    return out
  }

  private fun latestIncoming(): Map<String, Any?>? {
    val state = permissionState()
    if (state["readGranted"] != true) return null
    context().contentResolver.query(
      Telephony.Sms.CONTENT_URI,
      arrayOf(
        Telephony.Sms._ID,
        Telephony.Sms.THREAD_ID,
        Telephony.Sms.ADDRESS,
        Telephony.Sms.BODY,
        Telephony.Sms.DATE,
        Telephony.Sms.TYPE,
      ),
      "${Telephony.Sms.TYPE}=?",
      arrayOf(Telephony.Sms.MESSAGE_TYPE_INBOX.toString()),
      "${Telephony.Sms.DATE} DESC",
    )?.use { cursor ->
      if (!cursor.moveToFirst()) return null
      val idIdx = cursor.getColumnIndex(Telephony.Sms._ID)
      val threadIdx = cursor.getColumnIndex(Telephony.Sms.THREAD_ID)
      val addressIdx = cursor.getColumnIndex(Telephony.Sms.ADDRESS)
      val bodyIdx = cursor.getColumnIndex(Telephony.Sms.BODY)
      val dateIdx = cursor.getColumnIndex(Telephony.Sms.DATE)
      val id = if (idIdx >= 0) cursor.getLong(idIdx).toString() else return null
      val address = if (addressIdx >= 0) cursor.getString(addressIdx) ?: "" else ""
      if (address.isBlank()) return null
      return mapOf(
        "id" to id,
        "threadId" to (if (threadIdx >= 0) cursor.getLong(threadIdx).toString() else ""),
        "address" to address,
        "body" to (if (bodyIdx >= 0) (cursor.getString(bodyIdx) ?: "").take(500) else ""),
        "date" to (if (dateIdx >= 0) cursor.getLong(dateIdx).toDouble() else 0.0),
        "direction" to "in",
        "kind" to "sms",
      )
    }
    return null
  }

  private fun sendSms(address: String, body: String): Map<String, Any?> {
    val state = permissionState()
    if (state["sendGranted"] != true) {
      return mapOf("ok" to false, "error" to "SEND_SMS denied")
    }
    val trimmedAddress = address.trim()
    val trimmedBody = body.trim()
    if (trimmedAddress.isEmpty() || trimmedBody.isEmpty()) {
      return mapOf("ok" to false, "error" to "empty address or body")
    }
    return try {
      val manager =
        if (Build.VERSION.SDK_INT >= 31) {
          context().getSystemService(SmsManager::class.java)
        } else {
          @Suppress("DEPRECATION")
          SmsManager.getDefault()
        }
      if (trimmedBody.length > 160) {
        val parts = manager.divideMessage(trimmedBody)
        manager.sendMultipartTextMessage(trimmedAddress, null, parts, null, null)
      } else {
        manager.sendTextMessage(trimmedAddress, null, trimmedBody, null, null)
      }
      mapOf("ok" to true)
    } catch (e: Exception) {
      mapOf("ok" to false, "error" to (e.message ?: "send failed"))
    }
  }

  private fun mmsAddress(mmsId: Long): String {
    val uri = Telephony.Mms.CONTENT_URI.buildUpon().appendPath(mmsId.toString()).appendPath("addr").build()
    context().contentResolver.query(
      uri,
      arrayOf(Telephony.Mms.Addr.ADDRESS, Telephony.Mms.Addr.TYPE),
      null,
      null,
      null,
    )?.use { cursor ->
      val addressIdx = cursor.getColumnIndex(Telephony.Mms.Addr.ADDRESS)
      val typeIdx = cursor.getColumnIndex(Telephony.Mms.Addr.TYPE)
      var fallback = ""
      while (cursor.moveToNext()) {
        val address = if (addressIdx >= 0) cursor.getString(addressIdx) ?: "" else ""
        if (address.isBlank() || address == "insert-address-token") continue
        val type = if (typeIdx >= 0) cursor.getInt(typeIdx) else 0
        // 137 = FROM, 151 = TO
        if (type == 137) return address
        if (fallback.isEmpty()) fallback = address
      }
      return fallback
    }
    return ""
  }

  private fun mmsText(mmsId: Long): String {
    val uri = Telephony.Mms.CONTENT_URI.buildUpon().appendPath(mmsId.toString()).appendPath("part").build()
    context().contentResolver.query(
      uri,
      arrayOf(Telephony.Mms.Part.CONTENT_TYPE, Telephony.Mms.Part.TEXT),
      null,
      null,
      null,
    )?.use { cursor ->
      val typeIdx = cursor.getColumnIndex(Telephony.Mms.Part.CONTENT_TYPE)
      val textIdx = cursor.getColumnIndex(Telephony.Mms.Part.TEXT)
      while (cursor.moveToNext()) {
        val type = if (typeIdx >= 0) cursor.getString(typeIdx) ?: "" else ""
        if (type != "text/plain") continue
        val text = if (textIdx >= 0) cursor.getString(textIdx) ?: "" else ""
        if (text.isNotBlank()) return text
      }
    }
    return ""
  }

  private fun listMmsParts(messageId: String): List<Map<String, Any?>> {
    val state = permissionState()
    if (state["readGranted"] != true) return emptyList()
    if (!messageId.matches(Regex("^[0-9]+$"))) return emptyList()
    val mmsId = messageId.toLongOrNull() ?: return emptyList()
    val out = mutableListOf<Map<String, Any?>>()
    val uri =
      Telephony.Mms.CONTENT_URI.buildUpon()
        .appendPath(mmsId.toString())
        .appendPath("part")
        .build()
    context().contentResolver.query(
      uri,
      arrayOf(
        Telephony.Mms.Part._ID,
        Telephony.Mms.Part.CONTENT_TYPE,
        Telephony.Mms.Part.NAME,
      ),
      null,
      null,
      null,
    )?.use { cursor ->
      val idIdx = cursor.getColumnIndex(Telephony.Mms.Part._ID)
      val typeIdx = cursor.getColumnIndex(Telephony.Mms.Part.CONTENT_TYPE)
      val nameIdx = cursor.getColumnIndex(Telephony.Mms.Part.NAME)
      while (cursor.moveToNext()) {
        val partId = if (idIdx >= 0) cursor.getLong(idIdx) else 0L
        val type = if (typeIdx >= 0) cursor.getString(typeIdx) ?: "" else ""
        if (partId <= 0L || !isMmsAttachmentType(type)) continue
        val rawName =
          (if (nameIdx >= 0) cursor.getString(nameIdx) else null)
            ?: "part-$partId"
        out.add(
          mapOf(
            "partId" to partId.toString(),
            "name" to rawName.trim().ifEmpty { "part-$partId" },
            "mimeType" to type,
            "size" to 0,
          ),
        )
        if (out.size >= 8) break
      }
    }
    return out
  }

  private fun exportMmsPart(messageId: String, partId: String): Map<String, Any?> {
    val state = permissionState()
    if (state["readGranted"] != true) {
      return mapOf("ok" to false, "error" to "READ_SMS denied")
    }
    if (!messageId.matches(Regex("^[0-9]+$")) || !partId.matches(Regex("^[0-9]+$"))) {
      return mapOf("ok" to false, "error" to "bad mms id")
    }
    val parts = listMmsParts(messageId)
    val match = parts.firstOrNull { it["partId"] == partId }
      ?: return mapOf("ok" to false, "error" to "mms part gone")
    val uri = ContentUris.withAppendedId(Uri.parse("content://mms/part"), partId.toLong())
    val dir = File(context().cacheDir, "invx-sms")
    if (!dir.exists() && !dir.mkdirs()) {
      return mapOf("ok" to false, "error" to "cache unavailable")
    }
    val out = File(dir, "mms-$messageId-$partId")
    return try {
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
              return mapOf("ok" to false, "error" to "mms part exceeds 100 MiB")
            }
            output.write(buf, 0, n)
          }
        }
      } ?: run {
        out.delete()
        return mapOf("ok" to false, "error" to "mms part unreadable")
      }
      mapOf(
        "ok" to true,
        "path" to out.absolutePath,
        "name" to (match["name"] ?: "part-$partId"),
        "mimeType" to (match["mimeType"] ?: "application/octet-stream"),
        "size" to out.length(),
      )
    } catch (e: Exception) {
      out.delete()
      mapOf("ok" to false, "error" to (e.message ?: "export failed"))
    }
  }

  private fun isMmsAttachmentType(type: String): Boolean {
    return type.isNotEmpty() && type != "text/plain" && type != "application/smil"
  }

  private fun mmsAttachmentCount(mmsId: Long): Int {
    val uri = Telephony.Mms.CONTENT_URI.buildUpon().appendPath(mmsId.toString()).appendPath("part").build()
    var count = 0
    context().contentResolver.query(
      uri,
      arrayOf(Telephony.Mms.Part.CONTENT_TYPE),
      null,
      null,
      null,
    )?.use { cursor ->
      val typeIdx = cursor.getColumnIndex(Telephony.Mms.Part.CONTENT_TYPE)
      while (cursor.moveToNext()) {
        val type = if (typeIdx >= 0) cursor.getString(typeIdx) ?: "" else ""
        if (type.isNotEmpty() && type != "text/plain" && type != "application/smil") {
          count += 1
        }
      }
    }
    return count
  }
}
