# involvex-sync — Agent Guide

End-to-end encrypted link, clipboard, file, and command sharing between **Android (Expo)** and **Windows (Tauri)**. Prefer LAN at home; fall back to a Cloudflare Durable Object relay or MyFritz when away.

## Repository layout

| Path                                                           | Role                                                                                  |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| [`packages/protocol`](packages/protocol)                       | Shared wire protocol: frames, Noble crypto, URL allowlist, loop guard                 |
| [`apps/desktop`](apps/desktop)                                 | Tauri 2 tray app (Windows) — LAN WebSocket listener, UI, loopback control API         |
| [`apps/mobile`](apps/mobile)                                   | Expo development build (Android) — share intent, notifications, IME/a11y integrations |
| [`apps/cli`](apps/cli)                                         | `isync` CLI — talks to the running desktop app over loopback                          |
| [`workers/relay`](workers/relay)                               | Hibernating Durable Object ciphertext mailbox (`involvex-sync.involvex.workers.dev`)  |
| [`workers/oauth-token-exchange`](workers/oauth-token-exchange) | OAuth redirect bridge + token exchange (`involvex-sync-oauth`)                        |
| [`docs/architecture.md`](docs/architecture.md)                 | Architecture, trust model, transport, platform constraints                            |
| [`docs/protocol.md`](docs/protocol.md)                         | Wire protocol, payload types, signing, URL allowlist                                  |

> Mobile-specific agent instructions live in [`apps/mobile/AGENTS.md`](apps/mobile/AGENTS.md).

## Useful commands

Run from the repository root unless noted. This project uses **Bun workspaces** (`packageManager: bun@1.4.4`).

### Root (all workspaces)

```bash
bun install
bun run build        # build @involvex/protocol
bun test             # tests: @involvex/protocol + desktop services (gwsDrive)
bun check            # typecheck (Bun native) across protocol, desktop, mobile, cli, workers
bun lint             # Bun native linter
bun fmt              # Bun native formatter
bun run prebuild     # fmt + check + lint
```

### Desktop (Tauri + Vite)

```bash
bun run desktop:dev
bun run desktop:build
bun run desktop:installer       # same packaged build as desktop:build
bun run release                 # patch bump → CHANGELOG → commit → tag → push
bun run release -- --dry-run
# or from apps/desktop:
cd apps/desktop && bun run tauri dev
cd apps/desktop && bun run check
```

Requires Rust and WebView2. The app listens on TCP **17391** (WebSocket) and exposes a loopback control API on **127.0.0.1:17392** for `isync`. Close/minimize hides to tray. Use `bun run release` (not a manual version edit) so desktop `package.json` / `tauri.conf.json` / `Cargo.toml` stay aligned.

### CLI (`isync`)

With the desktop app running:

```bash
bun run isync -- status
bun run isync -- --json status
bun run isync -- clipboard get
bun run isync -- clipboard set "hello from PC"
bun run isync -- clipboard push
bun run isync -- clipboard history
bun run isync -- clipboard history --query foo
bun run isync -- clipboard resend <id>
bun run isync -- share https://example.com
bun run isync -- share https://youtu.be/dQw4w9wgGcQ --at 90
bun run isync -- doctor
bun run isync -- --json doctor
bun run isync -- find
bun run isync -- speak "hello from PC"
bun run isync -- media
bun run isync -- media play_pause
bun run isync -- messages
bun run isync -- calls
bun run isync -- call 5550100
bun run isync -- phone
bun run isync -- phone torch toggle
bun run isync -- location
bun run isync -- camera
bun run isync -- show
bun run isync -- keyboard type "hello"
bun run isync -- keyboard key enter
bun run isync -- completions powershell
# optional global shim: bun link --cwd apps/cli
# completions: isync completions powershell|bash|zsh
# regenerate checked-in copies: bun run scripts/generate-isync-completions.ts → scripts/completions/
```

### Mobile (Expo / Android)

Requires an **Expo development build** (not Expo Go). Use `bunx` for Expo tooling.

```bash
bun run mobile:start   # Metro (dev client)
bun run android        # debug install + Metro
bun run mobile:build   # release install, no Metro (--no-bundler)

cd apps/mobile
bunx expo prebuild --platform android
bun run check          # bun check + expo install --check
bun run build:apk      # APK only (needs android/ from prebuild)
```

Release APK output: `apps/mobile/android/app/build/outputs/apk/release/app-release.apk`.

### Workers (Cloudflare / Wrangler)

```bash
bun run relay:dev
bun run relay:deploy
bun run oauth:dev
bun run oauth:deploy        # wrangler deploy --env-file .env -c wrangler.toml
bun run oauth:deploy:prod
```

## Technologies

- **Runtime & tooling:** Bun (workspaces, `bun check`, `bun lint`, `bun fmt`, `bun test`), TypeScript
- **Shared protocol:** `@involvex/protocol` (workspace) — Noble crypto (`@noble/ciphers`, `@noble/curves`, `@noble/hashes`)
- **Desktop:** Tauri 2, Vite, React 19, `@tauri-apps/plugin-*` (autostart, clipboard, notification, opener, updater, process), `qrcode`
- **Mobile:** Expo SDK ~58, React Native 0.88, React 19, Expo Router/app config, `expo-camera`, `expo-notifications`, `expo-secure-store`, `expo-clipboard`, `expo-auth-session`, SAF/document picker, custom config plugins (e.g. cleartext traffic)
- **Workers:** Cloudflare Workers, Durable Objects (relay), Wrangler 4
- **Integrations:** `gws` (Google Workspace CLI) for desktop Drive uploads; Drive REST/OAuth on mobile; optional local `adb` for PC-side commands/screenshots

## Best practices & guidelines

### Security & protocol

- **E2E encryption is mandatory.** Pairing exchanges public keys in person (QR / Nearby Pair / Scan QR / pasted JSON). Frames are sealed with **X25519 + XChaCha20-Poly1305** and signed with **Ed25519**. The relay forwards opaque ciphertext only.
- **URL safety:** only `http:`/`https:` URLs without embedded credentials may be opened. Reject `file:`, `javascript:`, `intent:`, `data:` and similar unsafe schemes.
- **Remote commands are opt-in.** Phone→PC PowerShell, PC→phone Termux, and local ADB paths have explicit allow/settings gates. Respect caps and allowlists defined by the protocol/docs.
- **Clipboard/URL behavior:** clipboard sync applies to clipboard/history; do not auto-open URLs from clipboard sync. Use explicit share/send flows for browser-open behavior.

### Platform & product constraints

- **LAN vs away:** LAN pairing uses cleartext `ws://` on the local network (Android config supports this). Relay/MyFritz are for away-from-home, not a substitute for first-time LAN pairing.
- **Android 10+ clipboard limits:** background clipboard reads are restricted. Prefer Share intent; auto sync requires foreground or Sync Keyboard IME (as designed). The Send clipboard Quick Settings tile is an explicit send (active peer); it reads via Shizuku text when bound, otherwise a collapsed translucent trampoline activity.
- **Mobile builds:** changes affecting native config/plugins (e.g. cleartext traffic, camera/permissions, Quick Settings `TileService`) require a native rebuild/dev client — Expo Go is not sufficient.
- **Desktop tray behavior:** minimize/close hides to tray; release/startup behavior is intentional (see `docs/architecture.md`).
- **Desktop updater / tag release:** push `vX.Y.Z` only when that version matches `apps/desktop/src-tauri/tauri.conf.json` (and the desktop `package.json` / `Cargo.toml`). Signing uses GitHub secrets `TAURI_SIGNING_PRIVATE_KEY` + `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`; never commit `*.key` / the private key. Packaged builds pull `latest.json` from public GitHub Releases.

### Local ADB (screenshot, shell, mirror)

- **Serial targeting is mandatory.** Both `adb_screencap` and `run_adb_shell` accept `serial` and pass `-s <serial>`; with several devices (phone + emulator) an omitted serial fails with "more than one device". `adb_devices` returns the raw `adb devices -l` text and `apps/desktop/src/services/adbDevices.ts` does all parsing/serial selection (`adbDevices.test.ts` covers formats and precedence).
- **Never read stdout after exit.** Rust drains stdout/stderr on reader threads spawned right after `spawn()` — a multi-MB screencap PNG fills the OS pipe, adb blocks on write, and a parent that only reads after exit deadlocks (this was the original "screenshot always times out" bug).
- **Clipboard wants RGBA, not a path.** `adb_screencap` writes a temp PNG and `clipboard_set_image_from_path` / Rust `arboard` put decoded pixels on the OS clipboard. Never pass a filesystem path to `@tauri-apps/plugin-clipboard-manager` `writeImage` (that yields "Expected RGBA image data, found a file path"). Screenshot is ADB-only; mirror uses scrcpy.
- **Saved serials are hints, not identities.** `settings.adbSerial` guides selection but is never trusted: mDNS/TLS serials change on reconnect, so an unusable/absent hint must fall through to auto-detect (`resolveSerial` sets `staleSetting`) rather than error out.
- **Report real adb errors.** Map failures to actionable text via `describeAdbError` (missing binary, timeout, unauthorized, offline, not-a-PNG) — never a generic "Screenshot failed".
- **Do not run `adb` against a physical device during development.** `adb devices -l` reads are fine for diagnostics; installs, shell commands, and screencaps are verified by the user on the device.
- **Mirror stays local.** `start_scrcpy` / `stop_scrcpy` / `open_escrcpy` in `shell.rs` spawn scrcpy or Escrcpy with a validated serial; never stream H.264 over the relay. Validate serials with the same allowlist as Escrcpy (`^[\w.:[\]-]+$`). Argv builders and tests live in `apps/desktop/src/services/scrcpy.ts`.
- **LAN HTTP screen stream.** Phone `invx-screenstream` module: MediaProjection FGS + HTTP on **17393**; watch page serves MJPEG/JPEG. Wire `screen_stream` carries URLs/token only — never frames. Consent stays on-device; desktop only opens the LAN URL.
- **InVx Termux RUN_COMMAND.** Package id is `com.involvex.termux_app` but the service FQCN is `com.invapp.app.RunCommandService` (`namespace "com.invapp"`). Deliver results with a mutable broadcast PendingIntent + ResultReceiver (not `getService` — Android 12+ drops background starts from Termux). API companion: `com.involvex.termux_app.api` (`namespace com.invapp.api`).
- **Android 15 dataSync FGS timeout.** `InvxForegroundService` is `foregroundServiceType=dataSync`. After ~6h background in 24h the system calls `onTimeout` — must `stopSelf()` within seconds or the app crashes with `ForegroundServiceDidNotStopInTimeException`. Restart keepalive when the app returns to the foreground (resets the quota).

### Multi-host pairing (full mesh)

- **Peers are a list, never a singleton.** `load_peers`/`save_peer`/`remove_peer` on both platforms; the legacy single-peer key is folded in on first read (seed-on-read) and then deleted. Never add a "the one peer" field back.
- **Route by identity, not by socket.** `WireFrame.from` is cleartext — pick the decryption key from it. `body.to`, when present, must equal the local device id or the frame is dropped.
- **One active peer per side** drives clipboard / files / find-phone / remote commands; notes, secrets, the vault key, and text clipboard history are shared state and fan out to every connected host.
- **Phone→PC folder sync is recursive** (SAF tree, depth ≤8, `relativePath` on the wire; ledger keys use `flattenRelativePath`).
- **`termux_open_url` / `termux_clipboard_set` are legacy** (receive-only). Prefer `remote_command` with `shell: "termux"`.
- **Shared clipboard history** never writes the OS clipboard on receive — History UI / `isync clipboard resend` does.
- **Pair replies go back on the socket they arrived on.** Queue pending pair requests with their conn id; the session maps `deviceId → connId` from inbound frames and sends via `ws_send_to`, so the selected device gets the frame rather than the most recently connected one. Unpairing closes that device's socket (`ws_close`).
- **Never block the accept loop.** Each desktop socket is its own task; a phone that drops off Wi-Fi does not close its socket, so ping every 15 s and reap after 75 s of silence.
- **Socket identity is established, not assumed.** The phone sends a `ping` on connect; the desktop records `deviceId → connId` from inbound frames and replies with `ws_send_to`. Never fall back to `ws_send` when more than one device is paired — it addresses the newest socket, not the selected device.
- **Relay is a fallback for every payload**, not just share links: try LAN first, then the relay.
- **Phone reconnect uses backoff** (2.5 s → 5 s … 60 s, reset on open) and one socket per paired host.

### Development workflow

- **Use Bun** for installs and scripts; prefer `bunx` for Expo/EAS tooling in Bun projects.
- **Typecheck/lint/format** with repo scripts (`bun check`, `bun lint`, `bun fmt`). `bun check` runs Bun-native typechecking across workspaces (not `tsc --noEmit`).
- **Protocol changes** affect all clients/workers — update [`docs/protocol.md`](docs/protocol.md) and verify compatibility across `packages/protocol`, desktop, mobile, CLI, and relay.
- **Check paths/links** before publishing docs; keep command examples aligned with `package.json` scripts.

## Current work

See [`ROADMAP.md`](ROADMAP.md). Feature catalogue: [`suggestions.md`](suggestions.md).

## Learned preferences

- Prefer Bun for installs and scripts; use `bunx` for Expo/EAS tooling.
- Do not run `adb` install/shell/screencap against the physical device during development.
- Do not kill or interrupt unrelated cargo/rust processes; the user often builds other projects in parallel.

## Learned workspace facts

- Shared text clipboard history fans out via `clipboard_history_upsert` / `delete`; pins/search/retention are local-only and must not enter the wire payload.
- Image clipboard history stays local (path/URI); `listSharedClipboardHistory` returns text rows only.
- Android share can double-fire via `onShareText` plus `getSharedText`/AppState; dedupe before `sendShareUrl`.
- Explicit clipboard Send (UI/tray/history) must allow relay like other payloads and bypass LoopGuard so post-receive echoes are not silently dropped.
- Local `desktop:build` loads gitignored `apps/desktop/src-tauri/updater.key` when `TAURI_SIGNING_PRIVATE_KEY` is unset (updater artifacts need the private key whenever the public key is configured). `bun run desktop:installer` is the same script.
- Relay `GET /health` stays the static caps probe. `GET /health?deviceId=<pair>` returns that room's persisted diagnostic counters (`forwardedLive`, `queuedOffline`, `rejectedOversize`, `helloFailures`) and never frame contents.
- Loopback `POST /v1/share` rejects URLs that fail the http(s) allowlist. `POST /v1/remote` with `shell: pwsh` returns 403 unless the desktop snapshot has `allowRemotePwsh`. `isync` tests may set `ISYNC_CONTROL_URL` to another loopback origin only.
- Android release signing is applied by `apps/mobile/plugins/withReleaseSigning.js` only when `INVOLVEX_ANDROID_KEYSTORE_*` env vars or a gitignored `keystore.properties` are present. `apps/mobile/android/` stays generated; never commit a keystore.
- Relay PairRoom must restore admitted sockets from WebSocket attachments after Durable Object hibernation; in-memory `sessions` alone is wiped on wake.
- `device_status` (phone battery) must send only after a recent pong and ≤1/min per peer so offline relay queues are not filled; receivers drop samples older than ~2 minutes.
- Notification replies, action buttons, and dismiss sync reuse the Mirror to PC / Show phone notifications gates; `invx-notify` changes need a native rebuild. Desktop OTP **Copy code** stays local and must not enter shared clipboard history.
- Media session control reuses the Notification Listener (`invx-notify`); phone **Media session control** and desktop **Show phone media** are separate opt-ins. Artwork stays off the wire. Native rebuild required.
- Phone quick controls (`phone_control` / `phone_quick_state`) use a dedicated phone toggle (default off) and do not need Notification Listener access. DND/ringer need notification-policy access; brightness needs WRITE_SETTINGS. Native rebuild required.
- Peer `label` / `color` are local display fields; routing still uses `deviceId`. Clipboard auto-sync rules (`invx.clipboard.rules`) may skip or route, never auto-open URLs.
- Chunked file resume: re-offer the same `transferId`; receivers keep partial assemblers and reply `file_ack` (`offset` + bitmap). **LAN only for files** and the over-relay byte/sec cap are local settings; clipboard images may still use the relay.
- Two-way folder sync is opt-in on **both** sides (fresh `folder_sync_status` with `twoWayEnabled`), default off; otherwise sends stay legacy one-way. Declared two-way `file_*` sends are forced LAN-only and carry baseline hash + mtime; both-sided changes keep the original plus a `.conflict-…` copy (watchers ignore those names), and **deletions never propagate in v1**. Pure rules live in `packages/protocol/src/folderSync.ts`, mirrored in Rust `folder_sync.rs`.
- Photo list/fetch are metadata + existing `file_*` purposes (`photo_thumb` / `photo` / `photo_backup`). Phone **Share photos with PC** and desktop **Show phone photos** are separate opt-ins. Backup never deletes. `invx-photos` needs a native rebuild.
- Messages inbox (`message_thread` / `message_incoming` / `message_send`) is SMS/MMS via `invx-sms` (`READ_SMS` / `SEND_SMS`). MMS attachment bytes ride existing `file_*` frames with purpose `mms`. Phone **Share messages with PC** and desktop **Show phone messages** are separate opt-ins. Chat apps use notification reply only — never read WhatsApp/Telegram/Signal databases. Denied SMS permission degrades to the notification inbox. Native rebuild required.
- Calls v1 (`call_state` / `call_history` / `call_dial`) is opt-in via `invx-calls` (`READ_PHONE_STATE` / `READ_CALL_LOG` / `CALL_PHONE`). Phone **Share calls with PC** and desktop **Show phone calls** are separate opt-ins. Answer/decline needs the default-dialer role and is not implemented. No call audio. Denied CallLog hides history. Native rebuild required.
- Interactive remote terminal (`terminal_open` / `data` / `resize` / `close`) is PC→phone Termux only, LAN-only on both session layers, gated by phone **Allow remote terminal** and desktop **Show phone terminal** (separate from one-shot `remote_command`). The PTY daemon is python3 on Termux stdin via RUN_COMMAND, loopback `127.0.0.1:17394`. Native rebuild required.
- One-shot location (`location_request` / `location_share` / `location_status`) is foreground-only, never continuous, and omits SSID. Phone **Share location with PC** and desktop **Show phone location** are separate opt-ins. Fail-closed status on toggle/permission/fix errors. Native rebuild required (`expo-location`).
- Camera capture (`camera_capture` / `camera_status`) needs phone **Allow camera capture from PC**, desktop **Show phone camera**, and a per-request consent prompt. Bytes ride existing `file_*` with purpose `camera`. Timeout/decline fail closed. Native rebuild required.

### Sources used

This guide was compiled from repository sources present in this workspace: [`README.md`](README.md), [`package.json`](package.json), [`bunfig.toml`](bunfig.toml), workspace `package.json` files, [`docs/architecture.md`](docs/architecture.md), [`docs/protocol.md`](docs/protocol.md), and [`apps/mobile/AGENTS.md`](apps/mobile/AGENTS.md). No `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, or `Taskfile.yml` was found at the time of writing.
