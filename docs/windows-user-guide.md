# Windows user guide

Everything specific to the Windows desktop app (release v0.1.9): the tray,
the Explorer context menu, and drag-and-drop.

![Desktop app — Send tab](assets/desktop-send.png)

## System tray

involvex Sync is a tray app. Closing or minimizing the window hides it to
the system tray; the process keeps listening on TCP 17391.

- **Left-click the tray icon** to show the window again (or run
  `isync show`).
- **Tray menu:** Open, Send clipboard, Toggle phone torch, Toggle phone DND,
  Quit.
- **Tray tooltip:** shows the active peer's nickname (or pairing name) and
  battery level.
- On startup the window is shown; right after launching, minimize-to-tray is
  ignored for a few seconds so the window cannot get stuck tray-only.

If the window seems missing, check the tray overflow area (the `^` icon) and
click the involvex Sync icon — or run `bun run isync -- show` from a
terminal.

## Tabs at a glance

| Tab               | What it does                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------ |
| **Send**          | Quick-send links, clipboard, files; find phone; speak on phone; mirrored phone notifications and media |
| **Connection**    | LAN/relay status, pairing QR + JSON, paired devices, active-device picker                              |
| **Files**         | Send files, folder sync (PC → phone, PC → Google Drive), Drive browser                                 |
| **Photos**        | Phone photo albums and camera-roll backup (needs the phone opt-in)                                     |
| **Notes & Vault** | Synced end-to-end encrypted notes and secrets                                                          |
| **Commands**      | Termux commands on the phone, local `adb shell`, screenshot, scrcpy mirror, LAN screen stream          |
| **Keyboard**      | Type text / send keys to the phone (Sync Keyboard IME or accessibility)                                |
| **History**       | Shared text clipboard history (search, pin, resend)                                                    |
| **Settings**      | Relay, clipboard auto-sync rules, ADB/scrcpy paths and serial, folder-sync folders                     |

## Explorer context menu — "Send to Phone"

Right-click any file in Explorer and choose **Send to phone** (the menu
label installed by the scripts is _“An Handy senden”_) to send it to the
active phone. Files go through the loopback control API (`POST /v1/file`);
Windows Internet Shortcut (`.url`) files are read and sent as links instead
(`POST /v1/share`) — but only if the URL passes the http(s) allowlist.

The desktop app must be running (it serves `127.0.0.1:17392`); the menu
entry itself does not start it.

### Install

Per-user registry entry under
`HKCU\Software\Classes\*\shell\InvolvexSyncSendToPhone` — no admin rights,
idempotent (running it twice just rewrites the same key):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/install-windows-send-to-phone.ps1
```

It prints the registry key and the exact command it registered:

```
powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "<repo>\scripts\send-to-phone.ps1" "%1"
```

### Uninstall

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/uninstall-windows-send-to-phone.ps1
```

This removes only the `InvolvexSyncSendToPhone` key. If the menu entry is
not installed, the script says so and exits cleanly.

### Troubleshooting the context menu

- **Entry missing in Explorer:** re-run the install script, then restart
  Explorer or open a new Explorer window. The entry is per-user, so it only
  appears for the Windows account that ran the installer.
- **Nothing happens / error toast:** the desktop app is not running or no
  phone is paired/active. Start involvex Sync, check the Connection tab,
  then try again.
- **`.url` shortcut rejected:** only `http:`/`https:` URLs without embedded
  credentials are sent; `file:` and similar schemes are refused by design.

## Drag-and-drop

Drop content onto the desktop window to send it immediately:

- **Files** → sent to the active phone via the file-transfer path.
- **Links / URL text** → sent as `share_url` (allowlist-checked).
- **Internet Shortcut (`.url`) files** → opened and sent as links when the
  URL passes the allowlist.

The same drop zone exists on the **Send** tab (“Drop files or .url shortcuts
here to send immediately”) with a **Browse** button as the non-drag
alternative.

## Local ADB helpers (Commands tab)

- **Screenshot** runs `adb exec-out screencap -p` and puts the image on the
  PC clipboard. Needs `adb` on `PATH` and an authorized device.
- The **device picker** lists every `adb devices -l` entry with transport
  (USB / Wi-Fi / mDNS-TLS / emulator) and state; your choice is saved as
  `adbSerial`, but a stale saved serial falls back to auto-detection instead
  of failing.
- **Start Mirror / Stop Mirror** spawns local `scrcpy` (or Escrcpy) for the
  selected serial; **Open in Escrcpy** launches the Escrcpy GUI. Paths are
  configurable in Settings. Mirroring is local ADB only — it never travels
  over the Sync relay.

Details and failure modes:
[Troubleshooting — ADB and scrcpy](troubleshooting.md#adb-and-scrcpy).
