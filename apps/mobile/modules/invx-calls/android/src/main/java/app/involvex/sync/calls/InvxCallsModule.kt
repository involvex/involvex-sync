package app.involvex.sync.calls

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.CallLog
import android.telephony.PhoneStateListener
import android.telephony.TelephonyCallback
import android.telephony.TelephonyManager
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class InvxCallsModule : Module() {
  private var watching = false
  private var lastNumber = ""
  private var lastName = ""
  private var lastDirection = "in"
  private var lastPhase = "idle"
  private var lastTs = 0L
  private var legacyListener: PhoneStateListener? = null
  private var modernCallback: Any? = null
  private var phoneReceiver: BroadcastReceiver? = null

  override fun definition() = ModuleDefinition {
    Name("InvxCalls")

    AsyncFunction("permissionState") {
      permissionState()
    }

    AsyncFunction("listCalls") { offset: Int, limit: Int ->
      listCalls(offset, limit)
    }

    AsyncFunction("currentState") {
      currentState()
    }

    AsyncFunction("startWatch") {
      startWatch()
    }

    AsyncFunction("stopWatch") {
      stopWatch()
    }

    AsyncFunction("dial") { number: String ->
      dial(number)
    }

    OnDestroy {
      stopWatch()
    }
  }

  private fun context() =
    appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun permissionState(): Map<String, Any?> {
    val ctx = context()
    val callLog =
      ctx.checkSelfPermission(Manifest.permission.READ_CALL_LOG) ==
        PackageManager.PERMISSION_GRANTED
    val phoneState =
      ctx.checkSelfPermission(Manifest.permission.READ_PHONE_STATE) ==
        PackageManager.PERMISSION_GRANTED
    val call =
      ctx.checkSelfPermission(Manifest.permission.CALL_PHONE) ==
        PackageManager.PERMISSION_GRANTED
    return mapOf(
      "callLogGranted" to callLog,
      "phoneStateGranted" to phoneState,
      "callGranted" to call,
      "denied" to (!callLog || !phoneState),
    )
  }

  private fun listCalls(offset: Int, limit: Int): Map<String, Any?> {
    val state = permissionState()
    if (state["callLogGranted"] != true) {
      return mapOf(
        "calls" to emptyList<Map<String, Any?>>(),
        "total" to 0,
        "denied" to true,
      )
    }
    val rows = mutableListOf<Map<String, Any?>>()
    context().contentResolver.query(
      CallLog.Calls.CONTENT_URI,
      arrayOf(
        CallLog.Calls._ID,
        CallLog.Calls.NUMBER,
        CallLog.Calls.CACHED_NAME,
        CallLog.Calls.DATE,
        CallLog.Calls.DURATION,
        CallLog.Calls.TYPE,
      ),
      null,
      null,
      "${CallLog.Calls.DATE} DESC",
    )?.use { cursor ->
      val idIdx = cursor.getColumnIndex(CallLog.Calls._ID)
      val numberIdx = cursor.getColumnIndex(CallLog.Calls.NUMBER)
      val nameIdx = cursor.getColumnIndex(CallLog.Calls.CACHED_NAME)
      val dateIdx = cursor.getColumnIndex(CallLog.Calls.DATE)
      val durationIdx = cursor.getColumnIndex(CallLog.Calls.DURATION)
      val typeIdx = cursor.getColumnIndex(CallLog.Calls.TYPE)
      while (cursor.moveToNext()) {
        val id = if (idIdx >= 0) cursor.getLong(idIdx).toString() else ""
        if (id.isEmpty()) continue
        val rawNumber = if (numberIdx >= 0) cursor.getString(numberIdx) ?: "" else ""
        val number =
          if (rawNumber.startsWith("-") || rawNumber.isBlank()) "" else rawNumber.take(32)
        val name = if (nameIdx >= 0) cursor.getString(nameIdx) ?: "" else ""
        val date = if (dateIdx >= 0) cursor.getLong(dateIdx) else 0L
        val duration = if (durationIdx >= 0) cursor.getLong(durationIdx) else 0L
        val type = if (typeIdx >= 0) cursor.getInt(typeIdx) else 0
        val row = mutableMapOf<String, Any?>(
          "id" to id,
          "number" to number,
          "date" to date.toDouble(),
          "durationSec" to duration.toDouble(),
          "kind" to kindFromType(type),
        )
        if (name.isNotBlank()) row["name"] = name.take(80)
        rows.add(row)
      }
    }
    val total = rows.size
    val start = offset.coerceAtLeast(0)
    val end = (start + limit.coerceIn(1, 12)).coerceAtMost(total)
    val page = if (start >= total) emptyList() else rows.subList(start, end)
    return mapOf(
      "calls" to page,
      "total" to total,
      "denied" to false,
    )
  }

  private fun kindFromType(type: Int): String =
    when (type) {
      CallLog.Calls.INCOMING_TYPE -> "in"
      CallLog.Calls.OUTGOING_TYPE -> "out"
      CallLog.Calls.MISSED_TYPE -> "missed"
      CallLog.Calls.VOICEMAIL_TYPE -> "voicemail"
      CallLog.Calls.REJECTED_TYPE -> "rejected"
      CallLog.Calls.BLOCKED_TYPE -> "blocked"
      else -> "other"
    }

  private fun currentState(): Map<String, Any?> {
    val row = mutableMapOf<String, Any?>(
      "number" to lastNumber,
      "direction" to lastDirection,
      "phase" to lastPhase,
      "ts" to if (lastTs > 0L) lastTs.toDouble() else System.currentTimeMillis().toDouble(),
    )
    if (lastName.isNotBlank()) row["name"] = lastName
    return row
  }

  private fun startWatch(): Boolean {
    val state = permissionState()
    if (state["phoneStateGranted"] != true) return false
    if (watching) return true
    val tm =
      context().getSystemService(TelephonyManager::class.java) ?: return false
    if (Build.VERSION.SDK_INT >= 31) {
      val callback =
        object : TelephonyCallback(), TelephonyCallback.CallStateListener {
          override fun onCallStateChanged(callState: Int) {
            applyTelephonyState(callState, null)
          }
        }
      tm.registerTelephonyCallback(context().mainExecutor, callback)
      modernCallback = callback
    } else {
      @Suppress("DEPRECATION")
      val listener =
        object : PhoneStateListener() {
          @Deprecated("Deprecated in Java")
          override fun onCallStateChanged(state: Int, phoneNumber: String?) {
            applyTelephonyState(state, phoneNumber)
          }
        }
      @Suppress("DEPRECATION")
      tm.listen(listener, PhoneStateListener.LISTEN_CALL_STATE)
      legacyListener = listener
    }
    val receiver =
      object : BroadcastReceiver() {
        override fun onReceive(ctx: Context?, intent: Intent?) {
          if (intent?.action != TelephonyManager.ACTION_PHONE_STATE_CHANGED) return
          val extra = intent.getStringExtra(TelephonyManager.EXTRA_STATE)
          val number = intent.getStringExtra(TelephonyManager.EXTRA_INCOMING_NUMBER)
          val callState =
            when (extra) {
              TelephonyManager.EXTRA_STATE_RINGING ->
                TelephonyManager.CALL_STATE_RINGING
              TelephonyManager.EXTRA_STATE_OFFHOOK ->
                TelephonyManager.CALL_STATE_OFFHOOK
              else -> TelephonyManager.CALL_STATE_IDLE
            }
          applyTelephonyState(callState, number)
        }
      }
    val filter = IntentFilter(TelephonyManager.ACTION_PHONE_STATE_CHANGED)
    if (Build.VERSION.SDK_INT >= 33) {
      context().registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
    } else {
      @Suppress("UnspecifiedRegisterReceiverFlag")
      context().registerReceiver(receiver, filter)
    }
    phoneReceiver = receiver
    watching = true
    return true
  }

  private fun stopWatch() {
    if (!watching) return
    val tm = appContext.reactContext?.getSystemService(TelephonyManager::class.java)
    if (Build.VERSION.SDK_INT >= 31) {
      val callback = modernCallback as? TelephonyCallback
      if (tm != null && callback != null) {
        tm.unregisterTelephonyCallback(callback)
      }
      modernCallback = null
    } else {
      val listener = legacyListener
      if (tm != null && listener != null) {
        @Suppress("DEPRECATION")
        tm.listen(listener, PhoneStateListener.LISTEN_NONE)
      }
      legacyListener = null
    }
    val receiver = phoneReceiver
    if (receiver != null) {
      try {
        appContext.reactContext?.unregisterReceiver(receiver)
      } catch (_: Exception) {
        // Already unregistered.
      }
      phoneReceiver = null
    }
    watching = false
    lastPhase = "idle"
    lastTs = System.currentTimeMillis()
  }

  private fun applyTelephonyState(callState: Int, phoneNumber: String?) {
    val phase =
      when (callState) {
        TelephonyManager.CALL_STATE_RINGING -> "ringing"
        TelephonyManager.CALL_STATE_OFFHOOK -> "offhook"
        else -> "idle"
      }
    if (phase == "ringing") lastDirection = "in"
    if (phase == "offhook" && lastPhase != "ringing") lastDirection = "out"
    if (!phoneNumber.isNullOrBlank()) {
      lastNumber = phoneNumber.trim().take(32)
    } else if (phase != "idle") {
      fillFromLatestLog()
    }
    lastPhase = phase
    lastTs = System.currentTimeMillis()
    if (phase == "idle") {
      lastNumber = lastNumber
    }
  }

  private fun fillFromLatestLog() {
    if (permissionState()["callLogGranted"] != true) return
    context().contentResolver.query(
      CallLog.Calls.CONTENT_URI,
      arrayOf(
        CallLog.Calls.NUMBER,
        CallLog.Calls.CACHED_NAME,
        CallLog.Calls.TYPE,
      ),
      null,
      null,
      "${CallLog.Calls.DATE} DESC",
    )?.use { cursor ->
      if (!cursor.moveToFirst()) return
      val numberIdx = cursor.getColumnIndex(CallLog.Calls.NUMBER)
      val nameIdx = cursor.getColumnIndex(CallLog.Calls.CACHED_NAME)
      val typeIdx = cursor.getColumnIndex(CallLog.Calls.TYPE)
      val number = if (numberIdx >= 0) cursor.getString(numberIdx) ?: "" else ""
      val name = if (nameIdx >= 0) cursor.getString(nameIdx) ?: "" else ""
      val type = if (typeIdx >= 0) cursor.getInt(typeIdx) else 0
      if (number.isNotBlank()) lastNumber = number.trim().take(32)
      lastName = name.trim().take(80)
      if (type == CallLog.Calls.OUTGOING_TYPE) lastDirection = "out"
      if (type == CallLog.Calls.INCOMING_TYPE || type == CallLog.Calls.MISSED_TYPE) {
        lastDirection = "in"
      }
    }
  }

  private fun sanitizeDialNumber(raw: String): String {
    val number = raw.trim().take(32)
    if (number.isEmpty()) return ""
    if (Regex("""[:/\\?#;*]""").containsMatchIn(number)) return ""
    if (!Regex("""^\+?[0-9][0-9\s().-]{0,30}$""").matches(number)) return ""
    val compact = number.replace(Regex("""[\s().-]"""), "")
    if (!Regex("""^\+?[0-9]{3,20}$""").matches(compact)) return ""
    return number
  }

  private fun dial(raw: String): Map<String, Any?> {
    val number = sanitizeDialNumber(raw)
    if (number.isEmpty()) {
      return mapOf("ok" to false, "error" to "invalid number")
    }
    if (permissionState()["callGranted"] != true) {
      return mapOf("ok" to false, "error" to "CALL_PHONE denied")
    }
    return try {
      val intent =
        Intent(Intent.ACTION_CALL, Uri.fromParts("tel", number, null)).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
      context().startActivity(intent)
      lastDirection = "out"
      lastNumber = number
      lastPhase = "offhook"
      lastTs = System.currentTimeMillis()
      mapOf("ok" to true)
    } catch (e: Exception) {
      mapOf("ok" to false, "error" to (e.message ?: "dial failed"))
    }
  }
}
