# Getting started

Install involvex Sync on Windows and Android, pair the devices, and manage
several hosts. This guide is for release v0.1.9.

> Android steps in this guide were written from the current codebase and the
> Android build configuration; they could not be exercised on a physical
> device while writing the v0.1.9 documentation. Windows steps were verified
> against the v0.1.9 release installer on Windows.

## 1. Install on Windows

1. Download `involvex.Sync_0.1.9_x64-setup.exe` from the
   [v0.1.9 GitHub release](https://github.com/involvex/involvex-sync/releases/tag/v0.1.9).
   The release also contains `latest.json` (the Tauri updater channel) — you
   only need the `.exe` for a manual install.
2. Run the installer. It is a per-user install (no admin rights) and places
   the app in `%LOCALAPPDATA%\involvex Sync\`.
3. Start **involvex Sync** from the Start menu. The window opens on the
   **Connection** tab and the app also puts an icon in the system tray.
4. If Windows Firewall prompts you, allow inbound access for
   `involvex-sync-desktop.exe` on TCP **17391**. The phone must be able to
   reach this port on your Wi-Fi; pairing (not the network profile) is the
   security gate.

To uninstall later, use **Settings → Apps → involvex Sync** or run
`%LOCALAPPDATA%\involvex Sync\uninstall.exe`.

### From source instead

```bash
bun install
bun run desktop:dev    # Tauri dev — needs Rust and WebView2
bun run desktop:build  # packaged build
```

## 2. Install on Android

Android is distributed as an Expo **development build** — Expo Go cannot run
the native modules (camera pairing, notifications, keyboard, Termux
bridge). There is no APK asset in the v0.1.9 GitHub release, so build it
from source once:

```bash
# from the repository root
bun install
bun run android        # debug build: install + start Metro
# or a release build without Metro:
bun run mobile:build   # --no-bundler, does not steal a running Metro
```

`mobile:build` produces
`apps/mobile/android/app/build/outputs/apk/release/app-release.apk`, which
you can copy to the phone and install directly. Native changes (config
plugins such as cleartext traffic, camera, Quick Settings tiles, the
notification/screenshot modules) always require a rebuilt app — a Metro
reload is not enough.

## 3. Pair the phone with the PC

Pairing happens in person, on the same Wi-Fi, and exchanges public keys.
Do it once per device pair.

### Option A — Scan PC QR (recommended)

1. On the PC, open the **Connection** tab. It shows this PC's name, a short
   fingerprint, the pairing QR code, and a **Copy pairing JSON** button.
2. On the phone, open **Nearby → Scan PC QR** (needs the camera permission)
   and scan the QR code.
3. Review the pairing prompt and accept.

### Option B — Nearby Pair (mDNS)

1. On the phone choose **Nearby → Pair**. The phone discovers the PC on the
   local network and sends a pair request.
2. The PC shows an OS notification and brings its window forward, even if it
   was hidden in the tray.
3. Both sides show the same **6-digit code** (derived from both public keys).
   Only continue if the codes are identical — tap **Codes match** on both
   devices. If they differ, tap **Codes differ** and start over; treat a
   mismatch as a possible man-in-the-middle.
4. Keys are pinned only after both sides confirm. Reconnecting later with
   unchanged keys skips the code check.

### Option C — Paste JSON (fallback)

1. On the PC click **Copy pairing JSON**.
2. On the phone open **Connection → Advanced**, paste the JSON, and tap
   **Connect**.

This trusts the pasted payload as-is (no live code on the other device), so
only paste JSON you copied yourself directly from the PC.

### Check that pairing worked

- PC: the header pill changes from **No peer** to the paired device and the
  status on the Connection and Send tabs reads **Paired and connected**.
- Phone: the status strip reads **Live**.
- Optional, from the PC:

  ```bash
  bun run isync -- status
  bun run isync -- peers
  ```

  See the [CLI guide](cli.md).

## 4. First sends

- **Link phone → PC:** in any Android app use **Share → involvex Sync**. The
  PC browser opens the `http(s)` link.
- **Link PC → phone:** paste a link into the **Send** tab and choose
  **Send link**, or use `isync share <url>`.
- **Files PC → phone:** drag a file onto the desktop window, use the Files
  tab, or the Explorer context menu (see the
  [Windows user guide](windows-user-guide.md)).
- **Files phone → PC:** use **Files** on the phone and pick a save folder
  first (**Pick save folder**) so incoming files land in Downloads/SD via
  Android SAF instead of private app storage.
- **Clipboard:** enable auto-sync on both sides if you want it; Android 10+
  restricts background clipboard reads, so the Share sheet and the Sync
  Keyboard IME are the reliable paths (see
  [Troubleshooting](troubleshooting.md#clipboard-does-not-sync)).

## 5. Several devices (full mesh)

Pairing is a list, never a single slot: phone + PC + laptop all pair with
each other, and an older single pairing is picked up automatically.

- **Desktop — Connection tab → Paired devices:** pick the **active** device
  (dropdown or **Use** on a row), **Remove** to forget one device, or
  **Forget all devices** to clear the list. Each row can have a local
  nickname and colour; those never change routing.
- **Phone — Connection screen:** lists every paired host with its live
  state. **Use** picks the send target, **Connect** opens one host now,
  **Remove** unpairs.
- **What goes where:** clipboard, files, find-phone, and remote commands go
  to the **active** device. Notes, secrets, the vault key, and shared text
  clipboard history fan out to **every** connected host and catch up when a
  host comes back online.
- **CLI:** `isync peers` lists devices, `isync peer use <deviceId>` switches
  the active device.

The desktop only listens on the LAN; the phone dials each PC. A PC↔PC link
therefore goes over the relay (both PCs dial the same pair room).

## 6. Away from home (relay)

On the phone, leave the mode on `lan` — it fails over to the Cloudflare
relay automatically when Wi-Fi is gone. On the desktop, enable **Connect
Cloudflare relay** in Settings (persisted). The relay carries every payload
type, but prefer LAN for large files: chunked files over the relay need
both sides online, and mirroring never uses the relay. Details in
[Troubleshooting](troubleshooting.md#relay-when-away-from-home).

Next: [Windows user guide](windows-user-guide.md) ·
[CLI guide](cli.md) · [Troubleshooting](troubleshooting.md)
