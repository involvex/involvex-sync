# involvex Sync architecture

## Clients

| App             | Role                                                                      |
| --------------- | ------------------------------------------------------------------------- |
| `apps/desktop`  | Tauri 2 tray app. Listens on TCP `17391` (WebSocket). Opens http(s) URLs. |
| `apps/mobile`   | Expo development build. Connects outbound. Share intent + notifications.  |
| `workers/relay` | Cloudflare Durable Object. Ciphertext mailbox with short offline queue.   |

## Trust model

1. Devices generate Ed25519 + X25519 keypairs locally.
2. Pairing exchanges public keys via QR / Nearby Pair / Scan PC QR / pasted JSON in the same room.
3. Live LAN pairing (Nearby / pair-request) shows a shared 6-digit SAS derived from
   both Ed25519 public keys; keys are pinned only after both sides confirm the code
   matches. Reconnect with unchanged keys skips SAS. Paste/QR JSON remains an
   in-person trust of the payload (no live code on the other device).
4. Every frame is sealed (`X25519` + `XChaCha20-Poly1305`) and signed (`Ed25519`).
5. The relay stores and forwards opaque frames only.

## Pairing UX

1. Phone Nearby Pair opens `ws://` and sends `pair-request`. Desktop always OS-notifies
   and calls `show_main_window` (even when tray-hidden). Both sides show the same
   SAS; **Codes match** / **Codes differ** replace bare Accept/Reject. The desktop
   sends `pair-accept` after its confirm; the phone sends `pair-confirm` after
   its confirm; neither side calls `savePeer` before that.
2. Desktop QR is the same JSON as Advanced paste; phone **Scan PC QR** uses `expo-camera`.
3. Android allows cleartext for LAN (`usesCleartextTraffic`) so `ws://` works.
4. Desktop frontend queues early `ws-message` events until the React session mounts.
5. Send / Find / Sync Keyboard gate on live `peerConnected`, not only a stored peer.
6. Relay is for away-from-home; it is not a substitute for LAN pair.
7. Both apps must be on a build that understands `pair-confirm`; mixed old/new
   installs can pin asymmetrically.

## Transport preference

1. **LAN** — phone dials `ws://<desktop-ip>:17391` (preferred at home).
2. **MyFritz** — same encrypted frames to a forwarded host/port (optional).
3. **Cloudflare relay** — both sides dial `wss://involvex-sync.involvex.workers.dev/ws` when away.

## Auto clipboard sync

- Opt-in on **both** sides (default off): auto text + optional images.
- Desktop watches the OS clipboard while Live and pushes changes.
- Phone pushes when the app is foreground **or** Sync Keyboard IME is
  selected (IME may read clipboard on Android 10+). Share / Send remain.
- **Quick Settings tile (Send clipboard):** explicit one-tap send to the
  active paired device (same path as Home → Send clipboard to PC; never
  auto-opens URLs). Reads via bound Shizuku text when available, otherwise a
  collapsed translucent trampoline activity for a focused clipboard read
  (Android 12+ may show a system paste toast). Needs a native rebuild so the
  `TileService` is installed; then add the tile from the Quick Settings editor.
- Images travel as chunked `file_*` with `purpose: "clipboard"` (≤2 MiB).
- Clipboard sync never auto-opens URLs (stays on `clipboard_update` + history).
  Use the explicit Send link UI for `share_url` open-in-browser. An optional
  `timestampSeconds` on `share_url` may seek YouTube/Vimeo; other hosts open
  unchanged.
- **Shared text clipboard history:** `clipboard_history_upsert` /
  `clipboard_history_delete` fan out to every connected host and replay on
  peer-online (same pattern as notes). Receiving a history row does not write
  the OS clipboard — History UI Copy / Send (or `isync clipboard history` /
  `isync clipboard resend <id>`) does. Image history stays local. Search, pin,
  and retention caps are local-only; the mesh payload stays
  `{id, text, updatedAt}`.
- Echo suppression uses `LoopGuard` on text or image content hash.
- Not Microsoft Phone Link — same E2E stack as the rest of Sync.
- **Shizuku background clipboard (opt-in):** Settings toggle “Background
  clipboard (Shizuku)” (requires Auto sync). Binds a Shizuku UserService that
  polls primary text every ~1.2 s as shell UID and emits into the same
  `onClipboardText` → `sendClipboard` path. Text-only in the MVP (images still
  need foreground / IME when `autoClipboardImages` is on). No overlay focus
  trick and no auto-install of Shizuku. Re-authorize after reboot; OEM battery
  killers may still stop background work. Share / IME remain the defaults.

## Android constraints

- Background clipboard read is blocked (Android 10+). Share sheet is the
  reliable path; auto sync needs foreground, Sync Keyboard IME, or the
  opt-in Shizuku UserService poll (text-only). The Send clipboard Quick
  Settings tile uses Shizuku text or a brief focused trampoline activity.
- Opening a browser from the background uses a high-priority notification; tap runs `ACTION_VIEW`.
- Keepalive uses a `dataSync` foreground service so the WebSocket can stay up.
- Cleartext `ws://` LAN is allowed via config plugin `plugins/withCleartextTraffic.js`
  (requires a native rebuild after change).

## Termux (allowlist)

InVx Termux package: `com.involvex.termux_app`.

- Termux **defines** `com.involvex.termux_app.permission.RUN_COMMAND` (`dangerous`).
- `RunCommandService` is `exported` and gated by that permission.
- involvex Sync must `uses-permission` it, add `<queries>` for the package,
  request it at runtime, then `startForegroundService` with action
  `com.involvex.termux_app.RUN_COMMAND`.
- Paths use `$PREFIX/bin/...` (Termux expands). Remote shell is allowlisted
  `bash -lc` when “Allow remote Termux” is on.
- The same phone setting gates `speak_text`: the PC can ask the phone to
  read a short string aloud with the device TTS engine (`expo-speech`).
  That native module needs a development-client rebuild.
- **Phone setup (otherwise commands silently do nothing):**
  1. In `~/.termux/termux.properties` set `allow-external-apps=true`, restart Termux.
  2. Grant Sync the RUN_COMMAND permission when prompted.
  3. For `termux-toast` / `termux-open-url`: `pkg install termux-api`
     (and Termux:API companion app if your build needs it).

## Notification mirror

- Opt-in on both sides (default off).
- Phone: `NotificationListenerService` + setting “Mirror to PC”.
- Desktop: setting “Show phone notifications” → OS toast via
  `tauri-plugin-notification`.
- Wire payload: encrypted `notification_mirror` (title, body, package?, when,
  optional `notificationKey` + `canReply` + `actions[]`).
- Replies (opt-in with the same gates): desktop Send tab lists recent mirrored
  notifications that advertise a reply action and sends `notification_reply`
  back to the originating phone. The phone delivers it via the notification
  listener; dismissed or non-replyable notifications fail closed.
- Action buttons: desktop sends `notification_action` (`actionIndex` +
  `label`) for up to three non-reply actions. The phone re-checks the label
  before firing the PendingIntent.
- Dismiss sync is bidirectional: PC **Dismiss** sends `notification_dismiss`;
  phone swipe-away sends `notification_dismissed` so every host drops the
  row. Native rebuild required after pulling `invx-notify` changes.
- **Copy code** extracts a 4–8 digit OTP from the mirrored title/body and
  puts it on the desktop clipboard only. It is not written to shared
  clipboard history and is not synced to the phone.

## Phone quick controls

- Phone opt-in **Phone quick controls** (default off). Independent of media
  and of Notification Listener access.
- PC → phone `phone_control` (torch, DND, ringer, volume, brightness).
  Phone → PC `phone_quick_state` after a successful change so desktop
  toggles stay truthful.
- DND / ringer need Android notification-policy access; brightness needs
  Modify system settings. Missing grants fail closed.
- Desktop Connection tab, tray torch/DND, and `isync phone`. Native rebuild
  after pulling `invx-notify` changes.

## Calls v1

- Opt-in on both sides (default off). Phone: **Share calls with PC**.
  Desktop: **Show phone calls**.
- Native `invx-calls` reports ringing/active/idle via `READ_PHONE_STATE`,
  lists CallLog history with `READ_CALL_LOG`, and dials with `CALL_PHONE`
  (`ACTION_CALL`).
- Incoming-call notice is a desktop toast. History is hidden when CallLog
  access is denied. Dial-out fails closed with an actionable error.
- No call audio over Sync. Answer/decline/hangup are out of scope: Android
  10+ requires the default-dialer / `InCallService` role, which this app
  does not take. Native rebuild required.

## Messages inbox

- Opt-in on both sides (default off). Phone: **Share messages with PC**.
  Desktop: **Show phone messages**.
- Native `invx-sms` reads the Android SMS/MMS ContentProvider (`READ_SMS`)
  and sends with `SEND_SMS`. Chat-app databases are never opened.
- Denied SMS permission degrades to a notification-only inbox: replyable
  mirrored alerts still use the existing `notification_reply` path.
- Thread and message lists are paginated text payloads (relay-queue safe).
  Desktop can fetch MMS attachments on existing `file_*` frames
  (`purpose: "mms"`, path `mms/<messageId>/<name>`). Large attachments
  prefer LAN. Native rebuild required.

## One-shot location and camera

- Opt-in on both sides (default off). Phone: **Share location with PC** and
  **Allow camera capture from PC**. Desktop: **Show phone location** and
  **Show phone camera**.
- Location is a single foreground fix (`location_request` → `location_share`
  or fail-closed `location_status`). No continuous tracking, no SSID.
  Desktop opens an `https:` OpenStreetMap link through the URL allowlist.
  Location payloads are text-sized and may use the relay.
- Camera capture shows a per-request consent prompt on the phone. Decline,
  timeout, toggle-off, or missing permission reply `camera_status` with an
  error. Bytes travel on existing `file_*` frames with purpose `camera` and
  prefer LAN. Document scan and front camera are out of scope.
- Native rebuild required after adding `expo-location` / camera permission
  copy. `isync location` and `isync camera` poll the loopback snapshot.

## Photos browser and backup

- Opt-in on both sides (default off). Phone: **Share photos with PC** and
  optional **Photo backup to PC**. Desktop: **Show phone photos**.
- Native `invx-photos` reads MediaStore (`READ_MEDIA_IMAGES`, plus Android 14
  partial access). Denied access returns `photo_list.denied` and the desktop
  points at the existing Files / share-sheet path.
- Desktop Photos tab lists albums and a page of thumbnails. Thumbnails and
  full images travel on existing `file_*` frames (`photo_thumb` / `photo` /
  `photo_backup`). No new image payload.
- Backup copies new camera-roll items into a PC folder as `YYYY/MM/name` and
  never deletes. Large photos prefer LAN. Native rebuild required.

## Media session control

- Opt-in on both sides (default off).
- Phone: **Media session control** plus Notification access. `invx-notify`
  reads the active `MediaSession` (title/artist/album/playback/volume) and
  applies transport controls. Needs a native rebuild after pulling this module.
- Desktop: **Show phone media** → Send tab HUD and `isync media`.
- Wire: encrypted `media_state` (phone → PC) and `media_control` (PC → phone).
  Artwork is not sent. No audio stream over Sync.

## Desktop tray

- Close / minimize hides the main window; process stays in the system tray.
- Tray menu: Open / Send clipboard / Toggle phone torch / Toggle phone DND / Quit. Left-click restores the window.
- Tray tooltip shows the active peer nickname (or pairing name) and battery.
- Startup shows the window and ignores minimize-to-tray for ~3s (avoids a
  Windows resize race that left release builds tray-only).
- Loopback control API on `127.0.0.1:17392` for the `isync` CLI
  (`share`, `clipboard`, `find`, `speak`, `media`, `phone`, `show`, `status`).

## Files + remote commands

- Incoming files: configurable folder (desktop path; phone Documents subfolder).
- Desktop Files tab sends via HTML file picker; phone uses document picker /
  Android Share.
- **Folder sync (PC → phone):** opt-in watch on a PC directory (default
  `I:\Downloads\Involvex-Sync`). New/changed files debounce then send via the
  existing chunked transfer into the phone SAF save folder. Wire payloads carry
  optional `relativePath` (`notes/2026/a.pdf`) so the phone recreates
  subfolders under the SAF save tree; `name` stays the basename. Ledger and
  Drive object titles keep the flattened key (`notes__2026__a.pdf`) so already
  synced files are not re-sent. Soft cap 100 MiB; offline queue flushes when
  Live again.
- **Folder sync (phone → PC):** opt-in SAF watch folder on the phone (separate
  from the incoming save folder; UI can copy the save folder URI). Polls every
  2 s while Live; walks the SAF tree recursively (depth capped at 8 path
  segments, visited-URI guard against cycles) and sends `relativePath` so the
  PC recreates subfolders. Ledger keys use the flattened form
  (`notes__2026__a.pdf`) so the same basename in two folders is distinct.
  The dataSync keepalive foreground service emits `onFolderTick` so scans
  continue when the activity is backgrounded (status `watching (background)`).
  Without the service the status is `paused (background)`. Size must stay
  stable across two polls before enqueue. Mobile ledger
  (`invx-folder-sync-ledger.json`) avoids re-sends. Soft cap 100 MiB; queue
  flushes when Live again. Desktop receives via the normal incoming-files
  path. OEM battery killers can still stop background work.
- **Two-way folder sync (opt-in, default off):** both watches above plus a
  per-side two-way toggle. Effective only when **both** peers report
  `twoWayEnabled` in a fresh `folder_sync_status`; otherwise sends stay
  legacy one-way. Two-way sends declare `folderSyncMode` + baseline hash on
  `file_*` and are forced LAN-only. Receivers compare baseline/local/incoming
  (protocol `planFolderSyncReceive`, mirrored in Rust `folder_sync.rs`):
  both-sided changes keep the original and save a `.conflict-<stamp>-<hash8>`
  copy beside it; deletions are **never** propagated in v1. Ledger entries
  gain an optional content `hash`; legacy rows without one still work.
- **Folder sync (PC → Google Drive):** same watcher; opt-in second sink shells
  out to `gws drive +upload` (credentials from `gws auth login`). Separate
  Drive ledger in localStorage. Does not require the phone to be Live.
- **Drive browsing (read-only):** the desktop Files tab lists My Drive with
  `gws drive files list` (50 per page, `'root' in parents`, newest first).
  Folder rows drill down, files open in the Drive web UI via the URL
  allowlist, and "Use as sync folder" writes the folder id into settings.
  No uploads/deletes from the browser; each list action is one `gws` spawn.
- All desktop shell-outs (`gws`, `adb`, `pwsh`, `netsh`) are spawned with
  `CREATE_NO_WINDOW` so release builds (GUI subsystem, no console) never
  flash a console window. Argv-only, no shell; child pipes are drained on
  reader threads so large JSON pages cannot deadlock the capture.
- **Phone → Drive:** Expo app uses Drive REST + OAuth (`drive.file`). Dedicated
  Worker `workers/oauth-token-exchange` (`involvex-sync-oauth`): `GET /oauth`
  HTTPS bridge → `involvex-sync://oauth`; `POST /token` exchanges code+PKCE with
  the Web client secret (awesome-github-app pattern). Config via
  `app.json` / `app.config.js` `extra.oauth`.
- `remote_command`: phone → PowerShell on PC (opt-in); PC → Termux bash on
  phone (opt-in); PC also runs local `adb shell` without the wire protocol.
- **Interactive remote terminal (C2):** PC → phone only. Desktop **Show phone
  terminal** and phone **Allow remote terminal from PC** are separate opt-ins
  (both default off), independent of one-shot `remote_command`. The phone
  starts a one-shot Python PTY daemon inside InVx Termux (`pkg install python`)
  via the existing RUN_COMMAND permission; Sync talks to it on loopback
  `127.0.0.1:17394` only. Wire types are `terminal_open` / `terminal_data` /
  `terminal_resize` / `terminal_close`. Session layers refuse a relay path.
  Native rebuild required after pulling `invx-termux` terminal changes.
- **Local ADB (screenshot + shell):** Rust exposes `adb_devices` (raw
  `adb devices -l`), `adb_screencap {serial?}` and `run_adb_shell
{command, serial?}`. `exec-out screencap -p` output is drained on a reader
  thread from the moment of spawn — reading stdout only after exit deadlocked
  the capture on multi-MB PNGs (pipe fills → adb blocks → parent never sees
  exit). Parsing/serial selection lives in `services/adbDevices.ts`
  (`parseAdbDevices`, `resolveSerial`): saved `adbSerial` → auto-pick when
  exactly one usable device → error with a reason (`offline`,
  `unauthorized`, `ambiguous`, `no-device`). A saved serial that vanished or
  went unauthorized falls through instead of failing. mDNS/TLS serials are
  treated as hints, never identities.
- **Local mirror (scrcpy / Escrcpy):** Commands tab can `start_scrcpy` /
  `stop_scrcpy` (tracked child) or `open_escrcpy` (`--device-id=`). Paths
  resolve Settings → `ESCRCPY_SCRCPY` / PATH → common Escrcpy install dirs;
  if `scrcpy` is missing, `escrcpy mirror <serial>` is the fallback. Mirror
  is **not** sent over the E2E WebSocket/relay — USB/Wi‑Fi ADB only. CLI:
  `isync mirror start|stop`, `isync escrcpy open`, `isync screenshot`.
- **LAN HTTP screen stream:** phone Home card starts MediaProjection capture
  and a small HTTP server on port **17393** (MJPEG + watch page, optional
  PIN). Frames stay on the LAN; only a `screen_stream` status payload
  (URLs / token) may cross the paired channel. Desktop Commands → **Open
  screen stream**. Not WebRTC / RTSP; not a substitute for scrcpy input.
  Requires a native rebuild (`invx-screenstream` module).
- **Remote ADB screencap request:** phone may send `adb_screencap_request`;
  desktop runs local screencap and replies with a clipboard image when
  `allowRemoteAdbScreencap` is on.

## Multi-host pairing (full mesh)

Every device pairs with every other device — phone + PC + laptop is the
supported topology. Each pairing is an independent, symmetric relationship.

- **Storage:** keyring/SecureStore hold a _list_ of peers (`load_peers`,
  `save_peer`, `remove_peer`, `clear_peers`). The old single-peer slot is read
  once and folded in on first access (seed-on-read migration), then deleted.
  A pairing carries the last reachable `host`/`port` as a reconnect hint.
- **Routing:** `WireFrame.from` is cleartext, so the receiving session picks
  the decryption key by _sender identity_ instead of "the one peer". `body.to`
  is now enforced: a frame addressed to a different device id is dropped.
  The phone sends a `ping` immediately after connecting, which is what tells
  the desktop which socket belongs to which device.
- **Active peer:** each side has one send target (desktop dropdown / mobile
  “Use”). Clipboard, files, find-phone and remote commands go to the active
  device; notes, secrets and the vault key are shared state and go to every
  connected host (mobile loops open sockets; desktop `fanOutShared` seals a
  copy per paired peer and delivers via that peer’s LAN socket, with relay
  fallback only for the active peer’s room). Shared notes, secrets, and the
  vault key are also replayed to a host when that host becomes reachable
  (desktop `onPeerOnline` after the device↔socket map is established; mobile
  on host socket open; relay mailbox when LAN is down).
- **Pairing replies:** pair requests are queued with the socket they arrived
  on, so `accept`/`reject` answer on the same connection.
- **Desktop sockets:** one task per connection (`ws.rs`), keyed by conn id.
  The session keeps a `deviceId → connId` map learned from inbound frames, so
  outbound frames go to the _selected_ device via `ws_send_to`, not whichever
  socket connected last. `ws_send` remains the fallback when no mapping is
  known; `ws_conns` lists live sockets and `ws_close` drops one (unpairing
  closes the removed device's socket). Heartbeat pings every 15 s, dead peers
  reaped after 75 s of silence.
- **Phone sockets:** one WebSocket per paired host with its own backoff, so a
  sleeping PC does not block the laptop connection.

## Connectivity hardening

- **Relay self-id:** the room used to guess which half of `A:B` a connector
  was; a reconnecting device took the _other_ half and both peers silently
  stopped receiving. Clients now send `?self=<deviceId>` and the worker
  accepts it **only when it is one of the pair's two ids** (otherwise it falls
  back to the old guess) — otherwise anyone holding the pair string could sit
  in the room as a third, unremovable listener. The worker replaces a stale
  socket for that id, and `sanitizeId` rejects ids containing a colon.
- **Reconnect backoff:** flat 2.5 s retries hammered a sleeping PC and drained
  the phone battery. Now 2.5 s → 5 s → 10 s … capped at 60 s, reset on open.
- **Relay fallback for everything:** `sendRaw` tries the LAN socket first and
  falls back to the relay for any payload type — clipboard, files, notes,
  keyboard, links and commands — not just share links. The phone in `lan`
  mode fails over to that peer's relay room when the LAN socket dies; force
  `relay` mode skips LAN. Desktop persists `relayEnabled` and opens **one
  room per paired device** so notes/secrets can fan out off-LAN.
- **Relay hello:** each relay socket must send a signed
  `involvex-sync-relay-hello` (Ed25519 over room id + nonce). The worker pins
  the first verified public key per device id and rejects a takeover that
  only knows the two device ids.
- **Relay hibernation:** admitted sockets store
  `{ deviceId, roomId, admitted, connectedAt }` via `serializeAttachment`.
  On Durable Object wake the constructor rebuilds `sessions` from
  `getWebSockets()`; sockets without an admitted attachment are closed so
  the client reconnects and hellos. Pending sockets keep waiting for hello.
- **Relay limits:** live forward accepts sealed frames up to ~256 KiB (a
  sealed 64 KiB `file_chunk`). The offline mailbox only stores small frames
  (≤8 KiB) so a photo cannot evict clipboard/link/note messages. Prefer LAN
  for large transfers; both sides must be online for chunked files over the
  relay. Screen mirroring never uses the relay — use local scrcpy/Escrcpy or
  the phone’s LAN HTTP screen stream (JPEGs stay on the LAN).
  PC↔PC has no LAN dial from the desktop listener; both sides join the same
  relay rooms.
- **Firewall:** the inbound rule is `profile=any` (was private-only) because a
  laptop on public Wi-Fi or a phone hotspot is classified public. Pairing is
  still the gate, not the network profile.
- **Ping/Pong:** tungstenite never answers pings itself; unanswered pings made
  the peer's keepalive logic drop the connection.

## Sync Keyboard (PC → phone)

1. Protocol: `keyboard_text` / `keyboard_key` (allowlisted) + optional
   `keyboard_status` from the phone when the IME is active.
2. Android `InputMethodService` (`invx-ime`) — user enables and selects
   “involvex Sync Keyboard”; never auto-enable.
3. Optional `AccessibilityService` (`invx-a11y`) injects into the focused
   field when IME is not selected. Separate opt-in toggle; never auto-enable.
4. Gate: IME wins if active+enabled; else a11y if enabled+granted.
5. Phone reports `keyboard_status` with `active` + `mode` (`ime` | `a11y` |
   `none`) so the desktop Sync Keyboard tab unlocks for either path.
6. CLI: `isync keyboard type …` / `isync keyboard key enter` via loopback
   control (`POST /v1/keyboard`).
7. Kill switches: phone receive toggles, desktop “Send keys to phone”.
8. Out of scope: Bluetooth HID, mouse/touchpad, gamepad, screen scraping.

## Chunked file transfer

- `file_offer` / `file_chunk` / `file_ack` / `file_done` / `file_abort` (encrypted).
- Soft cap 100 MiB; legacy single `file_transfer` for small payloads.
- A dropped transfer re-offers the same `transferId`; the receiver keeps
  partial chunks for up to 10 minutes and answers with `file_ack`
  (`offset` + optional bitmap) so the sender continues instead of restarting
  at zero.
- **LAN only for files** and an over-relay bandwidth cap are local settings.
  Clipboard images may still cross the relay. Both sides must be online for
  chunked files over the relay.

## Find phone

- Desktop → phone `find_phone` (default ~30 s).
- Phone: full-screen overlay + vibration + high-priority notification; dismiss stops.
