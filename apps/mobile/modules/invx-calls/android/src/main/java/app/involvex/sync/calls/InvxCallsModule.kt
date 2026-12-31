package app.involvex.sync.calls

import android.Manifest
import android.content.Intent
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
  private var lastTelephonyState = TelephonyManager.CALL_STATE_IDLE
  private var liveDirection = "in"
  private var liveNumber = ""
  private var liveName = ""
  private var liveTs = 0L
  private var telephonyCallback: Any? = null
  @Suppress("DEPRECATION")
  private var phoneListener: PhoneStateListener? = null

  override fun definition() = ModuleDefinition {
    Name("InvxCalls")

    AsyncFunction("permissionState") {
      permissionState()
    }

    AsyncFunction("currentState") {
      currentState()
    }

    AsyncFunction("listHistory") { offset: Int, limit: Int ->
      listHistory(offset, limit)
    }

    AsyncFunction("dial") { number: String ->
      dial(number)
    }

    AsyncFunction("startWatch") {
      startWatch()
    }

    AsyncFunction("stopWatch") {
      stopWatch()
    }

    OnDestroy {
      stopWatch()
    }
  }

  private fun context() =
    appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun permissionState(): Map<String, Any?> {
    val ctx = context()
    val stateGranted =
      ctx.checkSelfPermission(Manifest.permission.READ_PHONE_STATE) ==
        PackageManager.PERMISSION_GRANTED
    val logGranted =
      ctx.checkSelfPermission(Manifest.permission.READ_CALL_LOG) ==
        PackageManager.PERMISSION_GRANTED
    val dialGranted =
      ctx.checkSelfPermission(Manifest.permission.CALL_PHONE) ==
        PackageManager.PERMISSION_GRANTED
    return mapOf(
      "stateGranted" to stateGranted,
      "logGranted" to logGranted,
      "dialGranted" to dialGranted,
      "denied" to !logGranted,
    )
  }

  private fun currentState(): Map<String, Any?> {
    val state =
      when (lastTelephonyState) {
        TelephonyManager.CALL_STATE_RINGING -> "ringing"
        TelephonyManager.CALL_STATE_OFFHOOK -> "offhook"
        else -> "idle"
      }
    return mapOf(
      "state" to state,
      "direction" to liveDirection,
      "number" to liveNumber,
      "name" to liveName,
      "ts" to if (liveTs > 0L) liveTs.toDouble() else System.currentTimeMillis().toDouble(),
    )
  }

  private fun listHistory(offset: Int, limit: Int): Map<String, Any?> {
    val state = permissionState()
    if (state["logGranted"] != true) {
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
        val number = if (numberIdx >= 0) cursor.getString(numberIdx) ?: "" else ""
        val name = if (nameIdx >= 0) cursor.getString(nameIdx) ?: "" else ""
        val date = if (dateIdx >= 0) cursor.getLong(dateIdx) else 0L
        val duration = if (durationIdx >= 0) cursor.getLong(durationIdx) else 0L
        val kind = callKind(if (typeIdx >= 0) cursor.getInt(typeIdx) else CallLog.Calls.INCOMING_TYPE)
        rows.add(
          mapOf(
            "id" to id,
            "number" to number,
            "name" to name.take(64),
            "date" to date.toDouble(),
            "durationSec" to duration.toInt(),
            "kind" to kind,
          ),
        )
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

  private fun dial(number: String): Map<String, Any?> {
    val state = permissionState()
    if (state["dialGranted"] != true) {
      return mapOf(
        "ok" to false,
        "error" to "CALL_PHONE denied — grant phone permission on the phone",
      )
    }
    val compact = number.replace(Regex("[\\s().-]"), "")
    if (!compact.matches(Regex("^\\+?[0-9]{3,20}$"))) {
      return mapOf("ok" to false, "error" to "number is not dialable")
    }
    return try {
      val intent = Intent(Intent.ACTION_CALL, Uri.parse("tel:$compact"))
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context().startActivity(intent)
      mapOf("ok" to true)
    } catch (e: Exception) {
      mapOf("ok" to false, "error" to (e.message ?: "dial failed"))
    }
  }

  private fun startWatch(): Boolean {
    val perm = permissionState()
    if (perm["stateGranted"] != true && perm["logGranted"] != true) {
      return false
    }
    if (watching) return true
    val telephony =
      context().getSystemService(TelephonyManager::class.java) ?: return false
    if (Build.VERSION.SDK_INT >= 31) {
      val callback =
        object : TelephonyCallback(), TelephonyCallback.CallStateListener {
          override fun onCallStateChanged(state: Int) {
            applyTelephonyState(state, "")
          }
        }
      telephony.registerTelephonyCallback(context().mainExecutor, callback)
      telephonyCallback = callback
    } else {
      @Suppress("DEPRECATION")
      val listener =
        object : PhoneStateListener() {
          @Deprecated("Deprecated in Java")
          override fun onCallStateChanged(state: Int, phoneNumber: String?) {
            applyTelephonyState(state, phoneNumber ?: "")
          }
        }
      @Suppress("DEPRECATION")
      telephony.listen(listener, PhoneStateListener.LISTEN_CALL_STATE)
      phoneListener = listener
    }
    watching = true
    liveTs = System.currentTimeMillis()
    return true
  }

  private fun stopWatch(): Boolean {
    if (!watching) return true
    val telephony = context().getSystemService(TelephonyManager::class.java)
    if (Build.VERSION.SDK_INT >= 31) {
      val callback = telephonyCallback as? TelephonyCallback
      if (callback != null) telephony?.unregisterTelephonyCallback(callback)
      telephonyCallback = null
    } else {
      @Suppress("DEPRECATION")
      phoneListener?.let { telephony?.listen(it, PhoneStateListener.LISTEN_NONE) }
      phoneListener = null
    }
    watching = false
    lastTelephonyState = TelephonyManager.CALL_STATE_IDLE
    liveDirection = "in"
    liveNumber = ""
    liveName = ""
    liveTs = System.currentTimeMillis()
    return true
  }

  private fun applyTelephonyState(state: Int, phoneNumber: String) {
    val previous = lastTelephonyState
    lastTelephonyState = state
    liveTs = System.currentTimeMillis()
    when (state) {
      TelephonyManager.CALL_STATE_RINGING -> {
        liveDirection = "in"
        if (phoneNumber.isNotBlank()) liveNumber = phoneNumber
        liveName = lookupName(liveNumber)
      }
      TelephonyManager.CALL_STATE_OFFHOOK -> {
        if (previous != TelephonyManager.CALL_STATE_RINGING) {
          liveDirection = "out"
        }
        if (phoneNumber.isNotBlank()) liveNumber = phoneNumber
        if (liveName.isBlank()) liveName = lookupName(liveNumber)
      }
      else -> {
        liveDirection = if (previous == TelephonyManager.CALL_STATE_RINGING) "in" else liveDirection
        liveNumber = ""
        liveName = ""
      }
    }
  }

  private fun lookupName(number: String): String {
    if (number.isBlank()) return ""
    if (permissionState()["logGranted"] != true) return ""
    context().contentResolver.query(
      CallLog.Calls.CONTENT_URI,
      arrayOf(CallLog.Calls.CACHED_NAME, CallLog.Calls.NUMBER),
      "${CallLog.Calls.NUMBER}=?",
      arrayOf(number),
      "${CallLog.Calls.DATE} DESC",
    )?.use { cursor ->
      if (cursor.moveToFirst()) {
        val nameIdx = cursor.getColumnIndex(CallLog.Calls.CACHED_NAME)
        if (nameIdx >= 0) return (cursor.getString(nameIdx) ?: "").take(64)
      }
    }
    return ""
  }

  private fun callKind(type: Int): String =
    when (type) {
      CallLog.Calls.OUTGOING_TYPE -> "outgoing"
      CallLog.Calls.MISSED_TYPE -> "missed"
      CallLog.Calls.REJECTED_TYPE -> "rejected"
      CallLog.Calls.BLOCKED_TYPE -> "blocked"
      CallLog.Calls.VOICEMAIL_TYPE -> "voicemail"
      else -> "incoming"
    }
}
