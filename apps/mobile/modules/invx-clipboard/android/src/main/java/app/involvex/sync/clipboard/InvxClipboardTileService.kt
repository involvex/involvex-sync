package app.involvex.sync.clipboard

import android.app.PendingIntent
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import android.widget.Toast

/**
 * Action tile (not toggleable): tap sends the phone clipboard to the active
 * paired device via [InvxClipboardBridge.requestQuickSend].
 */
class InvxClipboardTileService : TileService() {
  override fun onStartListening() {
    super.onStartListening()
    refreshTile()
  }

  override fun onClick() {
    super.onClick()
    val run =
      Runnable {
        InvxClipboardBridge.requestQuickSend(
          applicationContext,
          collapseAndStart = { intent ->
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
              val flags =
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
              val pi =
                PendingIntent.getActivity(applicationContext, 0, intent, flags)
              startActivityAndCollapse(pi)
            } else {
              @Suppress("DEPRECATION")
              startActivityAndCollapse(intent)
            }
          },
        )
      }
    if (isLocked) {
      unlockAndRun(run)
    } else {
      run.run()
    }
  }

  private fun refreshTile() {
    val tile = qsTile ?: return
    val connected = InvxClipboardBridge.isTileConnected(applicationContext)
    val peer = InvxClipboardBridge.tilePeerName(applicationContext)
    tile.label = getString(R.string.invx_clipboard_tile_label)
    tile.icon =
      android.graphics.drawable.Icon.createWithResource(
        this,
        R.drawable.invx_clipboard_tile_icon,
      )
    if (connected) {
      tile.state = Tile.STATE_ACTIVE
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        tile.subtitle = peer.ifBlank { null }
      }
    } else {
      tile.state = Tile.STATE_INACTIVE
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        tile.subtitle = getString(R.string.invx_clipboard_tile_not_connected)
      }
    }
    val flash = InvxClipboardBridge.consumeTileFlashSubtitle(applicationContext)
    if (flash != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      tile.subtitle = flash
    }
    tile.updateTile()
  }

  companion object {
    fun toastResult(context: android.content.Context, result: String) {
      val msg =
        when (result) {
          "sent" -> context.getString(R.string.invx_clipboard_tile_sent)
          "empty" -> context.getString(R.string.invx_clipboard_tile_empty)
          "failed" -> context.getString(R.string.invx_clipboard_tile_failed)
          else -> context.getString(R.string.invx_clipboard_tile_offline)
        }
      Toast.makeText(context.applicationContext, msg, Toast.LENGTH_SHORT).show()
    }
  }
}
