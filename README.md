# involvex Sync

Send links, clipboard text, files, notes, and commands between your
**Windows PC** and **Android phone** — end-to-end encrypted, LAN-first at
home, with an encrypted relay fallback when you are away.

![Desktop app — Connection tab with pairing QR](docs/assets/desktop-connection.png)

![Desktop app — Send tab](docs/assets/desktop-send.png)

## Install

### Windows (release v0.1.9)

1. Download `involvex.Sync_0.1.9_x64-setup.exe` from the
   [v0.1.9 GitHub release](https://github.com/involvex/involvex-sync/releases/tag/v0.1.9).
2. Run the installer (per-user install, no admin rights needed). It installs
   to `%LOCALAPPDATA%\involvex Sync\`.
3. Start **involvex Sync** from the Start menu. The app lives in the system
   tray — closing the window only hides it. Left-click the tray icon to bring
   the window back.
4. If Windows Firewall asks, allow inbound connections for
   `involvex-sync-desktop.exe` (TCP **17391**). Pairing still gates every
   connection; the firewall rule only lets the phone reach the listener.

### Android

There is no APK in the v0.1.9 release assets yet — Android builds come from
source as an Expo development build (Expo Go is not supported). Signed
release profiles are in `apps/mobile/eas.json`; you supply the keystore
(see [getting started](docs/getting-started.md#signed-android-release-you-supply-the-keystore)):

```bash
bun install
bun run android        # debug install + Metro
# or release build without Metro:
bun run mobile:build
```

Release APK output after a build:
`apps/mobile/android/app/build/outputs/apk/release/app-release.apk`.

Full walkthrough: [docs/getting-started.md](docs/getting-started.md).

## First steps

1. **Pair in the same room.** On the PC open the **Connection** tab — it shows
   a pairing QR code. On the phone use **Nearby → Pair** (same Wi-Fi) or
   **Scan PC QR**. For live LAN pairing both sides show the same 6-digit
   code: confirm only if the codes match (**Codes match**). You can also copy
   the pairing JSON on the PC (**Copy pairing JSON**) and paste it on the
   phone under Advanced.
2. **Check the status.** The PC should read **LAN up** and, after pairing,
   **Paired and connected**; the phone status strip shows **Live**.
3. **Send something.** Share a link from Android (**Share → involvex Sync**)
   to open it on the PC, or use the PC **Send** tab / drag-and-drop to push
   links, clipboard text, and files to the phone.

Details for several devices, folders, and the relay:
[docs/getting-started.md](docs/getting-started.md).

## What it does

- **Links & clipboard** — share URLs (the PC browser opens them), sync
  clipboard text/images, shared text clipboard history, Sync Keyboard.
- **Files** — chunked, resumable transfers (soft cap 100 MiB), folder sync
  both ways, phone photos browser + backup, MMS attachments.
- **Phone integration** — mirrored notifications with reply/action/dismiss,
  media-session control, phone quick controls (torch, DND, ringer, volume,
  brightness), SMS/MMS inbox, calls inbox (recent calls, dial from the PC —
  answer/decline stay on the phone, no call audio), one-shot location,
  consented camera capture, find-phone, speak-on-phone.
- **Notes & vault** — end-to-end encrypted notes and secrets shared across
  every paired host.
- **Away from home** — a Cloudflare Durable Object relay forwards opaque
  ciphertext only; the phone fails over automatically when LAN is gone.

Every payload is sealed with X25519 + XChaCha20-Poly1305 and signed with
Ed25519. Only `http:`/`https:` URLs without embedded credentials are ever
opened. See [docs/architecture.md](docs/architecture.md) and
[docs/protocol.md](docs/protocol.md) for the trust model and wire protocol.

## Guides

- [Getting started](docs/getting-started.md) — install, pair, manage devices
- [Windows user guide](docs/windows-user-guide.md) — tray, Explorer context
  menu, drag-and-drop
- [`isync` CLI](docs/cli.md) — all commands, `--json`, `doctor`, shell completions
- [Troubleshooting](docs/troubleshooting.md) — firewall, ports, relay,
  ADB/scrcpy, connection problems

## Security notes

- Pairing exchanges public keys in person (QR / Nearby Pair / pasted JSON).
  Never pair from a screenshot someone sent you.
- The relay never sees plaintext — it forwards sealed frames only.
- Clipboard sync never auto-opens URLs; opening a link is always an explicit
  share/send action.
- Remote commands (phone→PC PowerShell, PC→phone Termux) are opt-in on the
  receiving device.

## Development

This is a Bun workspaces monorepo (`packageManager: bun@1.4.4`). See
[AGENTS.md](AGENTS.md) for the full agent/developer guide.

```bash
bun install
bun run build          # build @involvex/protocol
bun test               # protocol + desktop + mobile + cli + relay tests
bun check              # typecheck (Bun native) across all workspaces
bun lint
bun fmt
bun run prebuild       # fmt + check + lint
```

### Desktop (Windows, from source)

```bash
bun run desktop:dev        # Tauri dev (needs Rust + WebView2)
bun run desktop:build
bun run desktop:installer  # same packaged installer build as desktop:build
```

The app listens on TCP **17391** (LAN WebSocket) and exposes a loopback
control API on **127.0.0.1:17392** for the `isync` CLI. Close/minimize hides
to the tray — left-click the tray icon (or `isync show`) if the window is
missing.

### Mobile (Android, from source)

```bash
bun run mobile:start   # Metro only
bun run android        # debug install + Metro
bun run mobile:build   # release install, no Metro (--no-bundler)
```

### Relay & workers

```bash
bun run relay:dev      # workers/relay (involvex-sync.involvex.workers.dev)
bun run relay:deploy
bun run oauth:dev      # workers/oauth-token-exchange
bun run oauth:deploy
```

## Repository layout

| Path                                                           | Role                                                   |
| -------------------------------------------------------------- | ------------------------------------------------------ |
| [`packages/protocol`](packages/protocol)                       | Frames, Noble crypto, URL allowlist, loop guard        |
| [`apps/desktop`](apps/desktop)                                 | Tauri 2 tray app — LAN WebSocket listener, UI, CLI API |
| [`apps/mobile`](apps/mobile)                                   | Expo development build — share intent + notifications  |
| [`apps/cli`](apps/cli)                                         | `isync` CLI (loopback control API)                     |
| [`workers/relay`](workers/relay)                               | Hibernating DO ciphertext mailbox                      |
| [`workers/oauth-token-exchange`](workers/oauth-token-exchange) | OAuth redirect bridge + token exchange                 |

Architecture and protocol internals:
[docs/architecture.md](docs/architecture.md) ·
[docs/protocol.md](docs/protocol.md)
