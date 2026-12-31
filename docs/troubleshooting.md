# Troubleshooting

Connection problems first, platform quirks second. If a step below tells you
to rebuild the Android app, that means a native change (config plugin,
permission, native module) — a Metro reload cannot apply it.

## Windows Firewall and ports

| Port              | What                                                   | Reachable from   |
| ----------------- | ------------------------------------------------------ | ---------------- |
| `17391`           | Desktop LAN WebSocket listener (phone dials in)        | LAN devices only |
| `127.0.0.1:17392` | Loopback control API for `isync` and the Explorer menu | This PC only     |
| `17393`           | Phone LAN HTTP screen stream (optional, on the phone)  | Same Wi-Fi only  |

- The desktop must accept inbound TCP on **17391**. The firewall rule the app
  installs is for **all network profiles** (`profile=any`): a laptop on
  public Wi-Fi or a phone hotspot is classified “public”, and a
  private-only rule would silently block pairing there. Pairing is still the
  security gate, not the network profile.
- Quick check (PowerShell):

  ```powershell
  Get-NetTCPConnection -LocalPort 17391 -State Listen   # should list involvex-sync-desktop
  bun run isync -- status                               # desktop ok · lan :17391 …
  ```

- Nothing listening? The app is not running (check the tray), or it crashed
  at startup. `isync` exits with code `2` when the loopback API on 17392 is
  unreachable — start involvex Sync first.
- `isync doctor` (or the desktop **Connection Doctor** card) lists the same
  read-only checks: LAN listener, firewall hint for TCP **17391**, active
  peer path, and latest RTT. It does not change settings.
- “LAN up” but the phone cannot connect: confirm both devices are on the
  same Wi-Fi/VLAN (guest-Wi-Fi client isolation blocks LAN ports), and that
  no third-party firewall is blocking `involvex-sync-desktop.exe`.
- The screen stream on **17393** only works while both devices share a
  routable LAN. The watch URL is plain HTTP on purpose; frames never cross
  the Sync relay.

## Pairing problems

- **Window does not appear on the PC:** pairing always raises the desktop
  window and sends an OS notification, even from the tray. If you missed it,
  open the Connection tab and look for the pending request.
- **6-digit codes differ:** stop. A mismatch means the two sides derived
  different keys — treat it as a possible man-in-the-middle, pair again in
  person, and check you held the phone toward the right PC when several
  devices are around.
- **Phone accepted, PC did not (or the reverse):** both apps must understand
  `pair-confirm`. A mixed old/new install can pin a peer on one side only —
  update both, remove the half-pairing on both sides, and pair again.
- **Nearby Pair finds nothing:** both devices need the same Wi-Fi and
  cleartext `ws://` LAN support (Android build with
  `usesCleartextTraffic`). Use **Scan PC QR** as the fallback.
- **Forgetting a device:** desktop Connection tab → **Remove** (or
  **Forget all devices**) also closes that device’s socket immediately.

## Relay (when away from home)

The relay is a Cloudflare Durable Object that forwards sealed frames only —
it can never read content. Both devices dial
`wss://involvex-sync.involvex.workers.dev/ws` and prove their identity with a
signed hello; the worker pins the first verified key per device.

- **Phone:** leave the mode on `lan`; it fails over to the relay when the LAN
  socket dies. Desktop: enable **Connect Cloudflare relay** in Settings
  (persisted) — one room per paired device.
- **Live but nothing arrives:** chunked files over the relay need **both
  sides online**. The offline mailbox only stores small frames (≤ 8 KiB —
  links, clipboard text, notes); a dropped large transfer does not queue,
  it resumes from the last ACK when both sides reconnect.
- **Suddenly disconnected after a while:** hibernating relays restore their
  sockets from WebSocket attachments on wake. If a stale socket lingers,
  restart the app or toggle the phone connection — the client re-hellos and
  the worker replaces the stale socket for that device id.
- **Prefer LAN for big payloads:** photos, MMS attachments, and files are
  fastest — and optionally enforced — on LAN. Settings can restrict files to
  LAN only and cap the over-relay byte rate. Clipboard images (≤ 2 MiB) may
  still cross the relay.
- Relay is **not** a substitute for first-time LAN pairing, and screen
  mirroring never uses it (local ADB/scrcpy or the phone’s LAN stream
  instead).
- **Relay health:** `GET https://involvex-sync.involvex.workers.dev/health`
  returns the static caps (`liveMaxChars`, `queueMaxChars`) and never
  includes room state. Add `?deviceId=<pair>` (the same `A:B` pair id the
  WebSocket uses) to read that room's diagnostic counters:
  `forwardedLive`, `queuedOffline`, `rejectedOversize`, `helloFailures`.
  Counters are persisted across Durable Object hibernation, are not
  billing-grade, and never include frame contents.

## Clipboard does not sync

Android 10+ blocks background clipboard reads, by design.

- Reliable paths: the Share sheet, copy while involvex Sync is in the
  foreground, the **Sync Keyboard IME**, or the one-tap **Send clipboard**
  Quick Settings tile (needs a native rebuild so the `TileService` exists).
- Auto-sync is opt-in on **both** sides (Settings; phone toggle). Text and
  images are separate switches; images travel as chunked files ≤ 2 MiB.
- Receiving a shared **history** row never overwrites your clipboard — use
  History → Copy/Send or `isync clipboard resend <id>`. OTP codes copied on
  the desktop stay local and are never written to shared history.
- Per-device auto-sync rules (Settings → Clipboard & history) can skip
  matches (e.g. regex, oversized images) or route them to a named peer.
  Rules never auto-open URLs from clipboard sync.
- Echo loops are suppressed by content hash (LoopGuard); if a clip looks
  stuck, copy it again — identical re-sends inside the guard window are
  dropped intentionally.

## ADB and scrcpy

Local only: commands, screenshots, and mirroring run `adb`/`scrcpy` on the
PC and never go through Sync.

- **“more than one device” / wrong device:** pick the exact serial in the
  Commands device picker (or Settings). `adb devices -l` shows every
  attached phone/emulator with its transport.
- **Saved serial stopped working:** mDNS/TLS serials rotate whenever the
  phone reconnects over Wi-Fi. Saved serials are hints, not identities —
  the app falls back to auto-detection when the saved one is gone or
  unauthorized; use **Refresh** in the picker to re-pick.
- **Screenshot times out:** the device must be `device` (not `unauthorized`
  — accept the USB-debugging prompt on the phone) or `online` (not
  `offline`). Check `adb devices -l` first; the app reports the concrete
  reason (missing binary, timeout, unauthorized, offline, not-a-PNG).
- **Mirror does not start:** install `scrcpy` (or Escrcpy) and put it on
  `PATH`, or set the paths in Settings (`ESCRCPY_SCRCPY` also works). The
  app tries scrcpy first, then `escrcpy mirror` for the validated serial.
- The phone’s built-in stream (Home → **Start stream**, port 17393) needs
  MediaProjection consent on-device and a browser on the same Wi-Fi; it is
  view-only MJPEG, not screen control.

## Phone unreachable / stale status

- The phone reconnects with backoff (2.5 s → 5 s … capped at 60 s, reset on
  connect), one socket per paired host. After Wi-Fi wakes, give it a few
  seconds; force **Connect** on the phone’s Connection screen if it stays
  down.
- The desktop pings every 15 s and reaps a socket after 75 s of silence, so
  a phone that left Wi-Fi can look connected briefly — the status pill/RTT
  is the truth, not the mere existence of a socket.
- Battery/media/quick-control samples older than ~2 minutes are dropped on
  receive, and the phone only sends them while the peer recently answered a
  ping (at most ~1×/min for battery). A stale tray battery therefore usually
  means “phone asleep/offline”, not a bug.
- OEM battery killers can stop the dataSync foreground service. Bringing
  involvex Sync to the foreground restarts keepalive (and resets the
  Android 15 dataSync quota).

## Remote commands do nothing

- **Phone → PC PowerShell:** opt-in on the desktop (“Allow remote
  PowerShell”); commands run through the desktop app.
- **PC → phone Termux:** opt-in on the phone (“Allow remote Termux”), plus in
  Termux itself set `allow-external-apps=true` in
  `~/.termux/termux.properties` and restart Termux; grant the RUN_COMMAND
  permission when prompted. `pkg install termux-api` is needed for
  `termux-toast`/`termux-open-url` helpers.
- Commands are capped at 2000 chars and allowlisted to `bash -lc` /
  PowerShell; anything else fails closed.
- `speak` uses the same phone opt-in as Termux commands and needs a native
  rebuild for the speech module.

## Still stuck?

1. `bun run isync -- --json status` — copy the JSON; it shows listener,
   peer path (lan/relay), RTT, and peer count.
2. Check both apps are the same release and that no half-pairing exists
   (remove + re-pair).
3. For LAN issues, re-check firewall + same-subnet first
   ([ports above](#windows-firewall-and-ports)) — most “relay works, LAN
   doesn’t” reports are client isolation or a private-only firewall rule.
