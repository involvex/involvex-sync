# involvex Sync

End-to-end encrypted link sharing (and clipboard) between **Android (Expo)**
and **Windows (Tauri)**. Prefer LAN at home; fall back to a Cloudflare Durable
Object relay (or MyFritz) when away.

## Layout

| Path                                     | Role                                                  |
| ---------------------------------------- | ----------------------------------------------------- |
| [`packages/protocol`](packages/protocol) | Frames, Noble crypto, URL allowlist, loop guard       |
| [`apps/desktop`](apps/desktop)           | Tauri 2 tray app — LAN WebSocket listener             |
| [`apps/mobile`](apps/mobile)             | Expo development build — share intent + notifications |
| [`workers/relay`](workers/relay)         | Hibernating DO ciphertext mailbox                     |

## Quick start

```bash
bun install
bun test
bun check   # typecheck (Bun native, replaces tsc --noEmit)
bun lint    # Bun native linter
bun fmt     # Bun native formatter
```

### Desktop (Windows)

```bash
bun run desktop:dev
# or: cd apps/desktop && bun run tauri dev
```

Needs Rust + WebView2. The app listens on TCP **17391**, shows a pairing QR,
and opens http(s) URLs from the phone. Close/minimize hides to the **tray** —
left-click the tray icon (or `isync show`) if the window is missing.

**Send to phone (Windows):**

- **Explorer context menu** — per-user registry under
  `HKCU\Software\Classes\*\shell\InvolvexSyncSendToPhone` calls the loopback
  control API (`POST /v1/file` for files, `POST /v1/share` for `.url` shortcuts).
  Install (no admin, idempotent):

  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts/install-windows-send-to-phone.ps1
  ```

  Uninstall:

  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File scripts/uninstall-windows-send-to-phone.ps1
  ```

  Requires the desktop app to be running (control listener on `127.0.0.1:17392`).

- **Drag-and-drop** — drop a file onto the desktop window (sends via `/v1/file`);
  drop a link or allowed URL text (sends via `/v1/share`). Internet Shortcut
  (`.url`) files are opened and sent as links when the URL passes the allowlist.

### CLI (`isync`)

With the desktop app running:

```bash
bun run isync -- status
bun run isync -- --json status           # machine-readable status / peers /
bun run isync -- --json peers            # notes list / clipboard history
bun run isync -- peers
bun run isync -- peer use <deviceId>
bun run isync -- notes list
bun run isync -- notes add "Title" "optional body"
bun run isync -- file C:\path\to\file.pdf
bun run isync -- remote termux "pm list packages | head"
bun run isync -- remote pwsh "Get-Date"
bun run isync -- clipboard get
bun run isync -- clipboard set "hello from PC"
bun run isync -- clipboard push          # OS clipboard → phone
bun run isync -- clipboard history       # shared text history
bun run isync -- clipboard history --query foo  # filter history
bun run isync -- clipboard resend <id>   # resend one history row
bun run isync -- share https://example.com
bun run isync -- find
bun run isync -- speak "hello from PC"
bun run isync -- media
bun run isync -- media play_pause
bun run isync -- messages
bun run isync -- messages send 5550100 "hello from PC"
bun run isync -- calls
bun run isync -- call 5550100
bun run isync -- show
bun run isync -- keyboard type "hello"
bun run isync -- keyboard key enter
bun run isync -- completions powershell
```

**Shell completions** (print from the CLI; checked-in copies are regenerated with
`bun run scripts/generate-isync-completions.ts`):

```powershell
# PowerShell (current session)
isync completions powershell | Out-String | Invoke-Expression
# Persist for later sessions
isync completions powershell | Add-Content $PROFILE
```

```bash
# Bash
source <(isync completions bash)

# Zsh
source <(isync completions zsh)
```

Desktop **Screenshot** (Send / Commands): `adb exec-out screencap -p` → PC
clipboard image. Needs `adb` on PATH and an authorized device. The Commands tab
has a device picker (auto-detect + Refresh) that lists every `adb devices -l`
entry with its transport (USB / Wi-Fi / mDNS-TLS / emulator) and state; the
choice is stored in settings as `adbSerial`. Auto-detect picks the single
connected device and falls back automatically when a saved serial disappears
(mDNS/TLS serials rotate whenever the phone reconnects).

**Mirror (local):** Commands → **Start Mirror** / **Stop Mirror** spawns
`scrcpy` (or `escrcpy mirror`) for the selected serial; **Open in Escrcpy**
launches the Escrcpy GUI with `--device-id=`. Paths are configurable under
Settings (or `ESCRCPY_SCRCPY` / PATH). This is USB/Wi‑Fi ADB only — not the
Sync relay.

**LAN HTTP screen stream:** phone Home → **Start stream** (MediaProjection
consent) hosts an MJPEG watch page on port `17393`. Open the listed URL in a
browser on the same Wi‑Fi, or use desktop Commands → **Open screen stream**.
JPEG frames stay on the LAN; only stream URLs cross Sync. Needs a native
rebuild after pulling (`invx-screenstream` module).

```bash
bun run isync -- screenshot
bun run isync -- mirror start
bun run isync -- mirror stop
bun run isync -- escrcpy open
```

Desktop **Settings → Clipboard & history** can add local auto-sync rules
(regex skip, skip oversized images, or route a match to a named peer). Rules
never open a URL from the clipboard.

Install a global shim (optional): `bun link --cwd apps/cli` then `isync status`.

### Pairing several devices

Pairing is full-mesh: every device pairs with every other one (phone + PC +
laptop is the supported setup). Each pairing is independent and stored in a
list — an old install's single pairing is picked up automatically on first run.

- **Desktop:** Connection tab → _Paired devices_ → pick the **active** device
  (dropdown, or _Use_ on a row). Clipboard, files, find-phone and remote
  commands go to the active device; notes, secrets and the vault key are shared
  and go to every connected host. _Remove_ forgets one device,
  _Forget all devices_ clears the list. Each row can set a local **nickname**
  and colour; those stay on this device and never change `deviceId` routing.
- **Phone:** Connection screen lists every paired host with its live state;
  _Use_ picks the send target, _Connect_ opens one host, _Remove_ unpairs it.
  One socket per host, each with its own reconnect backoff. Nicknames and
  colours are local to the phone.
- **Relay:** when away, the relay carries every payload type (not just links),
  falling back automatically when the LAN socket is unavailable. Prefer LAN
  for large files; do not expect video/mirroring over the relay.
  Dropped chunked transfers resume from the last ACK when both sides reconnect.
  Settings can keep files on LAN only and cap relay file speed.

Existing single-device setups keep working: the only pairing becomes the
active peer.

The desktop only _listens_ on the LAN, it never dials out. So the phone is the
device that dials both PCs; a PC↔PC link uses the relay (both sides dial the
same pair room). Everything else — pairing, encryption, notes, secrets, vault
key — is symmetric.

### Mobile (Android)

Requires a **development build** (not Expo Go):

```bash
# from repo root
bun run mobile:start     # Metro only
bun run android          # debug install + Metro
bun run mobile:build     # release install, no Metro (--no-bundler)

cd apps/mobile
bunx expo prebuild --platform android
bun run build:apk        # APK only (needs android/ from prebuild)
```

`mobile:build` uses `--no-bundler` so it does not steal a running Expo/Metro session.
Release APK: `apps/mobile/android/app/build/outputs/apk/release/app-release.apk`.

1. On the phone: **Nearby → Pair** (mDNS) or **Scan PC QR** (desktop Connection tab). Accept the pair banner on the PC (OS toast + window come forward).
2. After accept, status should read **Paired and connected**. Or paste desktop JSON under Advanced and tap **Connect**.
3. Share a link via Android Share → involvex Sync — the PC browser opens. Send / Find / Files / Sync Keyboard need a live WebSocket (status strip: Live).
4. On the phone, **Pick save folder** (Files card) so incoming files land on SD / Downloads via Android SAF — not private app storage. Optional **Folder sync → PC** watches a SAF folder while the app is foreground and Live and pushes new/changed files (including subfolders, depth ≤8) to the PC incoming directory.
5. Remote commands: phone **Run on PC** (PowerShell, opt-in on desktop); PC **Commands** tab for Termux (opt-in on phone) or local `adb shell`. **Speak on phone** (`isync speak`, Send tab) uses the same remote-command opt-in and needs a native rebuild for `expo-speech`. Notification mirroring is opt-in on both sides; when a mirrored alert has a reply action, desktop **Send → Phone notifications** can send a reply back to the phone. Native rebuild required after pulling `invx-notify` changes. Phone **Media session control** plus desktop **Show phone media** shares now playing and play/pause/skip (`isync media`); same Notification access, native rebuild. Phone **Phone quick controls** lets the PC toggle torch, DND, ringer, volume, and brightness (`isync phone`); dedicated opt-in, native rebuild. Phone **Share photos with PC** plus desktop **Show phone photos** browses the camera roll and can back up new photos by year/month; MediaStore permission and a native rebuild required. Large photos prefer LAN. Phone **Share messages with PC** plus desktop **Show phone messages** lists SMS/MMS threads, sends SMS, saves MMS attachments, and falls back to mirrored chat notifications when SMS permission is denied (`isync messages`). Native rebuild required. Chat-app databases are never read. Large MMS parts prefer LAN. Phone **Share calls with PC** plus desktop **Show phone calls** mirrors ringing/active calls, lists recent CallLog rows, and dials from the PC (`isync calls` / `isync call`). Answer/decline stay on the phone. No call audio. Native rebuild required.
6. Away from home: mode `relay` (Cloudflare) or `myfritz` with your forwarded host — not for first-time LAN pair.

LAN pairing uses cleartext `ws://` (Android `usesCleartextTraffic`). Rebuild the Android
dev client after pulling cleartext / camera plugin changes.

### Relay

```bash
bun run relay:dev
# deploy: bun run relay:deploy
# workers.dev: involvex-sync.involvex.workers.dev
```

The worker never decrypts. Free-plan limits apply (hibernation WebSockets,
small offline queue for text-sized frames). Live rooms forward sealed
`file_chunk` frames (both sides must be online); prefer LAN for large files.
Enable **Connect Cloudflare relay** on the desktop (persisted) and leave the
phone on **lan** mode — it fails over to the relay when Wi‑Fi is gone.

## Google Drive sync (desktop)

Opt-in: watch the same outbound sync folder and upload new/changed files with
[`gws`](https://github.com/googleworkspace/cli) (independent of PC → phone sync).

```bash
# install CLI (or download a release binary onto PATH)
npm install -g @googleworkspace/cli
gws auth login -s drive
gws drive files list --params '{"pageSize": 5}'
```

In the desktop **Files** tab: enable **Folder sync → Google Drive**, optional Drive
folder ID, then **Test gws connection**. Drop files into the sync folder; status
shows uploads.

**Phone:** Dedicated OAuth Worker (same pattern as awesome-github-app):

```bash
# workers/oauth-token-exchange — set secrets, then:
bun run oauth:deploy
```

Web OAuth client redirect URI:

`https://involvex-sync-oauth.involvex.workers.dev/oauth`

Secrets: `GOOGLE_OAUTH_CLIENT_ID_WEB` / `GOOGLE_OAUTH_CLIENT_SECRET_WEB`.
Put the client ID in `apps/mobile/app.json` → `extra.oauth.webGoogleClientId`
(or Settings override). Do **not** register `involvex-sync://` on the Web client.

## Security notes

- Pairing exchanges public keys in person (QR / paste).
- Frames: X25519 + XChaCha20-Poly1305, Ed25519 signatures.
- Only `http`/`https` URLs without credentials are opened.
- Android 10+ blocks background clipboard reads — use Share for reliability.
- Opening the phone browser from Windows uses a notification (tap to open).

## Docs

- [docs/architecture.md](docs/architecture.md)
- [docs/protocol.md](docs/protocol.md)
