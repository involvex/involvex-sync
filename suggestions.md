# involvex Sync — Feature Suggestions

> Shippable queue: [`ROADMAP.md`](ROADMAP.md). This file is the detailed catalogue.

Analysis of the repository as it stands today (protocol v1, Bun workspaces,
`@involvex/protocol`, Tauri desktop, Expo Android app, Cloudflare relay workers).
This document lists features that are **not yet implemented** but fit the
existing architecture and trust model. Every item names the files/subsystems it
would touch so it can be turned into an implementation plan directly.

Product target for the current queue: Microsoft Phone Link daily-driver parity
first, with KDE Connect power-user features second.
[NectarLink](https://github.com/thtbee/nectarlink) is a feature-checklist
reference only — do not copy GPL code. involvex Sync keeps its own E2E protocol,
opt-in gates, and LAN-first transport.

Effort key: **S** ≈ half a day, **M** ≈ 1–3 days, **L** ≈ 1+ week (often needs a
native rebuild or a protocol change).

## Baseline — what already exists

Do not re-implement these; build on them:

- Full-mesh pairing (QR / Nearby / paste), Ed25519 + X25519 identity, sealed
  frames (`XChaCha20-Poly1305`) signed with Ed25519 — `packages/protocol`.
- LAN WebSocket listener on TCP **17391** (cleartext on the local network only)
  with Cloudflare Durable-Object relay fallback, signed relay hello, per-peer
  rooms, offline queue — `workers/relay`.
- Text + image clipboard sync, shared text clipboard history, loop guard,
  opt-in Shizuku background text polling.
- URL share → `open_allowed_url` (strict `http(s)` allowlist), Find phone.
- Chunked files (100 MiB soft cap, `relativePath`), folder sync PC→phone,
  phone→PC (SAF tree), PC→Google Drive, read-only Drive browser, OAuth worker.
- Notification mirror, local ADB screenshot/shell, scrcpy/Escrcpy mirror,
  Sync Keyboard (IME + accessibility), remote PowerShell/Termux commands.
- Notes + encrypted secrets vault, vault-key catch-up, multi-host fan-out.
- Tauri tray app with loopback control API (`127.0.0.1:17392`) and the `isync`
  CLI; 7 UI themes; manual mobile tab navigation.
- Clipboard history search/pin/retention, RTT indicator, `isync --json`,
  Windows Send-to-phone + drag-and-drop, vault biometric unlock, device
  nicknames/colours, battery `device_status`, TTS `speak_text`, notification
  reply, SAS pairing, clipboard rules. See [`ROADMAP.md`](ROADMAP.md) Done.

Constraints that apply to every new item:

- Frames stay E2E sealed; the relay forwards opaque ciphertext (live ≈256 KiB,
  offline queue ≤8 KiB). Text and small-control payloads may fall back to the
  relay. Media bytes, photos, and call signalling are LAN-first.
- Every feature is opt-in on both sides. Camera, mic, location, and screen
  need explicit phone consent. Clipboard sync never auto-opens URLs. Only
  `http:`/`https:` URLs without credentials may be opened.
- Mirror, video, and audio never traverse the relay. Existing paths stay:
  local `scrcpy`/Escrcpy over ADB, and the phone LAN HTTP MJPEG watch page on
  port **17393** (view-only).
- Android 10+ limits apply (background clipboard, SMS/call permissions,
  default-dialer restrictions, MediaProjection consent). Native module or
  permission changes need an Expo development-client rebuild.
- Update [`docs/protocol.md`](docs/protocol.md) in the same PR as any new
  payload in `packages/protocol/src/types.ts`.

---

## Gap analysis vs KDE Connect, Phone Link, and NectarLink

Sources:

- [KDE Connect](https://kdeconnect.kde.org/)
- [Microsoft Phone Link help](https://support.microsoft.com/en-us/windows/apps/phonelink/)
  and [requirements](https://support.microsoft.com/en-us/windows/apps/phonelink/phone-link-requirements-and-setup)
- [NectarLink](https://github.com/thtbee/nectarlink) README
  ([raw](https://raw.githubusercontent.com/thtbee/nectarlink/main/README.md),
  [nectarlink.org](https://nectarlink.org))

| Capability                              | involvex Sync                                       | KDE Connect                     | Phone Link                       | NectarLink                   | Next item           |
| --------------------------------------- | --------------------------------------------------- | ------------------------------- | -------------------------------- | ---------------------------- | ------------------- |
| Pairing, E2E frames, LAN + away path    | Have                                                | Have                            | Have (account + Microsoft cloud) | Have                         | —                   |
| Link share / handoff                    | Have (open URL)                                     | Have                            | Have (cross-device resume)       | Have (timestamp/maps)        | Later Handoff v2    |
| Clipboard text/image + history          | Have                                                | Have                            | Have                             | Have                         | —                   |
| File / folder transfer                  | Have (no resume)                                    | Have                            | Have                             | Have (resume, Explorer)      | N7                  |
| Find phone + battery                    | Have                                                | Have                            | Partial                          | Have                         | —                   |
| Notification mirror + reply             | Have (actions, dismiss, OTP)                        | Have                            | Have                             | Have (actions, dismiss, OTP) | —                   |
| Remote keyboard typing                  | Have                                                | Partial                         | Partial                          | Have                         | —                   |
| Remote shell (one-shot)                 | Have (opt-in)                                       | Have (commands)                 | Missing                          | Have                         | Later C1/C2         |
| Screen view / local mirror              | Have (MJPEG LAN + scrcpy)                           | Partial                         | Have (Phone screen)              | Have (120 fps + input)       | Research spike      |
| Media session control                   | Missing                                             | Have                            | Have                             | Have                         | N1                  |
| Phone quick controls (torch/DND/volume) | Missing                                             | Partial                         | Partial (DND/mute)               | Have                         | N2                  |
| Camera photo / scan                     | Missing                                             | Missing                         | Have (phone-as-camera)           | Have                         | N2b                 |
| Photos browser + backup                 | Have                                                | Partial (file browse)           | Have                             | Have                         | —                   |
| Messages inbox                          | Have                                                | Partial (SMS via notifications) | Have                             | Have                         | —                   |
| Calls                                   | Have (notify, dial-out, history; no answer/decline) | Missing                         | Have                             | Have                         | —                   |
| Timeline / activity log                 | Missing                                             | Missing                         | Partial                          | Have                         | Later Timeline v1   |
| Connection diagnostics                  | Partial (RTT)                                       | Partial                         | Partial                          | Have (Connection Doctor)     | Later Doctor        |
| Two-way folder sync + conflicts         | Partial (one-way each way)                          | Missing                         | Missing                          | Have                         | Later two-way sync  |
| PC-from-phone (lock, touchpad)          | Missing                                             | Have                            | Missing                          | Have                         | Research spike      |
| Per-app phone windows                   | Missing                                             | Missing                         | Have (select OEMs)               | Have (elevated)              | Research spike      |
| Webcam / mic / speaker / Deck           | Missing                                             | Missing                         | Instant Hotspot / camera         | Have                         | Non-goal this round |

### Have or mostly have

- Link sharing, clipboard (text/image/history), file/folder transfer, find
  phone, battery status, notification mirror + reply, remote keyboard typing,
  remote shell (one-shot), screen view (MJPEG) and local mirror (scrcpy).

### Partial — finish first (Phone Link tier)

- **Media session control (B4 → N1):** `media_state` / `media_control` are not
  in `packages/protocol/src/types.ts`. Phone media cannot be paused/skipped
  from the PC, and PC media cannot be controlled from the phone.
- **Phone quick controls (split from B3 → N2):** no torch, DND, ringer, volume,
  or brightness. involvex Sync currently has battery, find, and speak only.
- **Notification actions (B5 follow-up → N3):** done. Action buttons,
  bidirectional dismiss-sync, and one-time-code Copy ship with the same
  Mirror-to-PC gates as reply. Progress/Live-Update rendering is still out of
  scope.
- **Photos (→ N4):** done. MediaStore browser, thumbnails, and year/month
  backup. Denied access falls back to the existing file picker.
- **Transfers (C4 → N7):** `file_chunk` carries `index` only. Dropped large
  transfers restart from zero; there is no bandwidth cap or scheduling.

### Missing — Phone Link tier, needs new modules/permissions

- **Messages inbox (N5):** done. SMS/MMS threads, send, and MMS attachments.
  Chat apps stay on notification reply.
- **Calls (N6):** done for v1. Incoming-call notice, dial-out, and CallLog
  history. Answer/decline stay on the phone after the Telecom spike.
- **Handoff/continuity:** `share_url` opens links, but there is no
  open-at-timestamp for video/maps. Later Handoff v2.
- **Timeline/Activity:** History tab + recent-file events only. Later Timeline v1
  can be built from existing stores.

### Missing — KDE tier, demote behind Phone Link tier

- PC-from-phone: lock/sleep/wake/shutdown as first-class actions (today only
  via opt-in `remote_command`), touchpad/air-mouse, presentation remote.
  Pointer control must stay off the relay. Research spike only this round.
- Interactive remote terminal (C2) and plugin/custom-command system (C1) stay
  in Later. C1 reuses allowlisted executors only.

### Missing — NectarLink polish tier

- Connection Doctor: high value given LAN/relay/MyFritz modes. Cheap version
  reads existing ping/RTT/status and lists checks before any auto-fix.
- Per-app phone windows and 120 fps mirrored input/audio/recording: blocked on
  a privileged path (wireless debugging / Shizuku elevated + scrcpy
  `--new-display`). Research spike only. Never stream H.264 over the relay.
- Two-way folder sync with conflict copies: today one-way each direction plus
  ledger. Builds on N7 resume.

### Explicit non-goals for this round

- macOS/Linux desktop apps, phone-as-webcam/mic/speaker, Deck/widgets/command
  palette, cloud accounts/backup, reading third-party chat databases,
  default-dialer takeover, any video/audio over the Cloudflare relay.

---

## A. Quick wins — reuse existing stores and payloads

### A1. Clipboard history: search, pin/favourites, retention settings — **S** — done

The history store (`apps/desktop/src/services/clipboardHistory.ts`,
`apps/mobile/src/clipboardHistory.ts`) is a flat 50-row list with no filtering.
Add a local `pinned` flag, a text query filter, and configurable retention.
Wire a search field into the desktop **History** tab and the mobile Home screen,
plus `isync clipboard history --query <text>`. Pins stay local (like image
history) so nothing new goes on the wire.

### A2. Device nicknames, colours and status in the tray — **S** — done

`StoredPeer` (`apps/desktop/src/services/identity.ts`) has only `name` and
`deviceId`. Add an editable `label` + `color`, show it in the Connection tab,
mobile Connection screen and peer chips, and reflect the active device in the
tray tooltip / menu. Small change, big usability gain in a multi-host mesh.

### A3. Connection quality (RTT) indicator — **S** — done

`ping`/`pong` payloads already exist in `packages/protocol/src/types.ts`. Measure
round-trip time in `apps/desktop/src/services/session.ts` and
`apps/mobile/src/session.ts`, expose it in `StatusBody`
(`apps/desktop/src-tauri/src/control.rs`), and show a latency badge in the
status strip and `isync status`. Also distinguishes LAN from relay paths.

### A4. `isync --json` + shell completions — **S** — done

`apps/cli/src/isync.ts` prints human text only. Add a global `--json` flag that
emits machine-readable objects for `status`, `peers`, `notes` and `clipboard
history`, and generate PowerShell/Bash/Zsh completion scripts under `scripts/`.
Makes the CLI scriptable without changing the control API.

### A5. Windows "Send to phone" context menu + drag-and-drop — **S/M** — done

`Plan.md` phase 6 explicitly wanted a Windows context menu. Add a registry
install/uninstall script in `scripts/` that calls `isync share <url>` and
`isync file <path>` (both endpoints already exist in `control.rs`), and accept
file/URL drops on the desktop window in `apps/desktop/src/App.tsx`. Reuse
`parseAllowedUrl` — no new protocol work.

### A6. Biometric/quick unlock for the secrets vault — **S/M** — done

`expo-local-authentication` is already a mobile dependency. Add optional
biometric unlock, an auto-lock timeout, and "copy value, clear clipboard after
N seconds" to the secrets panel (`apps/desktop/src/components/NotesVaultPanel.tsx`,
`apps/mobile/src/secretsStore.ts`). Pure client-side; vault AEAD unchanged.

---

## B. Device & OS integration — small protocol additions

### B1. Device status telemetry (battery, charging, Wi-Fi) — **M** — done

KDE Connect-style: phone periodically sends a `device_status` payload
(battery %, charging) over the existing encrypted session. Desktop shows it in
the tray / Connection tab. SSID is omitted (location permission). Text-only,
≤8 KiB, relay-queue compatible.

### B2. "Speak on phone" (TTS) — **M** — done

PC → phone `speak_text` (cap 500). The phone speaks with `expo-speech` when
**Allow remote Termux** is on. Desktop Send tab and `isync speak` send it.

### B3. Camera photo and torch control — **M/L** — split into N2 + N2b

Plan.md phase 9 listed `termux-camera-photo` and `termux-torch`. Torch and the
other phone toggles are **N2**. Camera capture is **N2b** (Later). Do not
implement B3 as a single combined payload.

### B4. Media session control — **M/L** — promoted to N1

Mirror Android media metadata (title/artist/album/artwork) and accept
play/pause/next/prev/volume commands from the desktop. Implementation notes
live under **N1**. This is the single most "Phone Link"-like missing feature.

### B5. Interactive notification replies — **M** — done

Extend `notification_mirror` with optional reply action metadata; desktop
renders a reply box and sends `notification_reply` back to the phone, which
uses the existing `NotificationListenerService` to deliver it. Keep it opt-in
on both sides, matching the current notification mirror gates. Action buttons,
dismiss-sync, and OTP copy are **N3**.

### B6. One-time location share — **M**

Phone sends current lat/lon (plus accuracy + timestamp) on demand; desktop
opens it in the browser via `parseAllowedUrl` (maps URL) or shows coordinates.
Adds `expo-location`, a `location_share` payload, a desktop button and
`isync location`. Make it explicitly one-shot, never continuous tracking.

---

## C. Power-user features from `Plan.md` (v1.0 goals)

### C1. Plugin / custom-command system — **L**

Plan.md v1.0 lists a plugin system. Define a small manifest (`name`,
`command`, `args`, `shell`, `timeoutMs`, `requiresOptIn`) under a new
`plugins/` workspace; desktop loads manifests, shows them as buttons in the
Commands tab and exposes `isync run <plugin>`. Reuse the existing
`run_pwsh`/`remote_command` executors and their allowlists — plugins only
reference named, pre-approved commands, never arbitrary code from the wire.
Stays in Later (KDE power-user, not Phone Link daily-driver).

### C2. Interactive remote terminal — **L**

Plan.md phase 10 wanted SSH-over-WebSocket. Add `terminal_open` /
`terminal_data` / `terminal_close` payloads and a PTY bridge to InVx Termux
(allowlisted), with a small xterm.js panel in the desktop. Must be gated
separately from one-shot `remote_command` and never traverse the relay by
default. Stays in Later.

### C3. Pairing with a short authentication string (SAS) — **M** — done

Live LAN pairing shows a shared 6-digit `pairingSas` on both screens; keys pin
only after desktop **Codes match** → `pair-accept` and phone **Codes match** →
`pair-confirm`. Reconnect with unchanged keys skips SAS. Paste/QR JSON stays
in-person trust of the payload.

### C4. Resumable transfers, bandwidth caps and scheduling — **M/L** — promoted to N7

`file_offer`/`file_chunk`/`file_abort` exist but a dropped transfer restarts
from zero. Implementation notes live under **N7**. Prerequisite for reliable
N4 photo backup.

### C5. Clipboard rules / auto-actions — **M** — done

A small rule engine (regex → action) on the desktop: skip, skip oversized
images, or route a match to a named peer. Rules never open a URL from the
clipboard. Implemented as local settings; no new wire fields.

---

## D. Quality, packaging and reach

### D1. Shipping: Windows installer + signed Android release — **M**

Plan.md v1.0 goals. Configure Tauri's NSIS/MSI bundle in
`apps/desktop/src-tauri/tauri.conf.json` and add `bun run desktop:installer`;
document EAS build/submit for the dev-client → production Android release using
`bunx eas-cli` (mobile AGENTS.md). Add checksum/publishing notes to README.

### D2. Localisation (English + German) — **M**

`Plan.md` is German while the UI is English-only. Extract strings from
`apps/desktop/src/App.tsx` and the mobile screens into locale files; add a
language setting to `DesktopSettings` / `appSettings.ts`. No protocol change.

### D3. Accessibility & keyboard navigation pass — **S/M**

Focus rings, ARIA labels and logical tab order in the desktop React UI, plus
screen-reader labels on the mobile manual tab bar (`TabBar.tsx`). Align with
`typeui-fundamentals` / `web-design-guidelines` checks.

### D4. Automated E2E verification of the loopback API — **M**

`control.rs` has no integration test; the CLI is exercised manually. Add a
test harness that boots the app (or a stub control server) and asserts every
`/v1/*` route from `isync`, including rejection paths (bad URL, disabled
PowerShell). Ties directly into the existing `bun test` workspace script.

### D5. Relay observability — **S/M**

Expose counters (frames forwarded, queued, rejected oversize, hello failures)
on the worker's `/health` endpoint in `workers/relay/src/index.ts`. Helps
diagnose "why did my clipboard not arrive" without decrypting anything.

---

## E. Phone Link daily-driver (Now)

These N-items are the current [`ROADMAP.md`](ROADMAP.md) Now queue, in order.

### N1. Media session control — **M/L** (promoted B4) — done

Phone Link / KDE Connect both treat media HUD as core. New `media_state` /
`media_control` payloads in `packages/protocol/src/types.ts`. Phone-side hook:
extend `apps/mobile/modules/invx-notify` or add `invx-media`. Handlers in
`apps/mobile/src/session.ts` and `apps/desktop/src/services/session.ts`. Desktop
media HUD in Send/Connection (`apps/desktop/src/App.tsx`). Loopback
`POST /v1/media` in `apps/desktop/src-tauri/src/control.rs` and `isync media`
in `apps/cli/src/isync.ts`. Text-sized payloads, relay-safe. Opt-in on both
sides. Native rebuild if a new module is required. No artwork bytes over the
relay; keep metadata small enough for the offline queue. Update
`docs/protocol.md` in the same PR. Degraded mode: if the media session is
unavailable, hide the HUD instead of guessing.

### N2. Phone quick controls — **M** (split from B3) — done

`phone_control` payload (`torch`, `dnd`, `ringerMode`, `volume`, `brightness`)
gated like `speak_text` (remote-command opt-in on the phone). Torch uses the
existing camera module; DND needs notification-policy access with a settings
deep-link fallback when the grant is denied. Desktop toggles in the Connection
tab and tray (`apps/desktop/src/App.tsx`). `isync phone torch|dnd|volume` via
a new `control.rs` route. Text-sized, relay-safe. Native rebuild. Denied
permission must fail closed with an actionable status, not a silent no-op.

### N3. Notification actions, dismiss sync, OTP copy — **M** — done

Reply already exists (`notification_reply`, B5). Extend `notification_mirror`
with optional `actions[]` (`id` / `label` / `kind` including reply, dismiss,
open). Add `notification_action` / `notification_dismiss` payloads, delivered
through `apps/mobile/modules/invx-notify/android/src/main/java/app/involvex/sync/notify/InvxNotifyListenerService.kt`.
Desktop renders action buttons plus a Copy-code control: regex OTP from the
notification body, never stored in clipboard history. Same Mirror-to-PC gates
as reply. Text-sized, relay-safe. Native rebuild for `invx-notify`. Older
phones omit the new fields and still toast as before.

### N4. Photos browser + photo backup — **L** — done

New `invx-photos` module reading MediaStore (images, date-taken, albums) with
`READ_MEDIA_IMAGES` and Android 13+ partial photo access. Desktop Photos view
lists thumbnails via the existing chunked `file_*` path (LAN preferred,
size-capped). Opt-in backup watcher copies new camera-roll items into a PC
folder by year/month and never deletes anything; reuse folder-sync ledger
patterns in `apps/desktop/src/services/folderSyncLedger.ts`. Image bytes stay
on existing `file_*` frames — no new image payload. Relay UI must say large
photos prefer LAN. Denied MediaStore access falls back to the existing file
picker. Native rebuild. N7 resume should land before relying on backup of
large rolls.

### N5. Messages inbox v1 (SMS/MMS + chat notifications) — **L** — done

`message_thread` / `message_incoming` / `message_send` payloads (text-sized,
relay-safe). Phone module with `READ_SMS` / `SEND_SMS`, runtime-gated, plus a
per-feature switch. Desktop Messages tab (conversation list, reply, new SMS)
and `isync messages`. Chat apps without SMS permission surface as enhanced
notifications; reply uses the N3 path. Do not read WhatsApp/Telegram/Signal
databases. MMS attachments ride existing `file_*`. Document this limit in
`docs/architecture.md` and `docs/protocol.md`. Denied SMS permission degrades
to the notification inbox only. Native rebuild.

### N6. Calls v1 + Telecom spike — **L** — done

Time-box a spike (notes in this file) on answer/decline via `TelecomManager` /
connection service **without** becoming the default dialer. Committed v1 ships
regardless:

- incoming-call mirror payload `call_state` (number / name / direction);
- PC toast with decline-callback only where the OS allows it;
- PC dial-out (`POST /v1/call` in `control.rs` → phone `ACTION_CALL` intent,
  `CALL_PHONE` runtime permission);
- recent-calls list from the `CallLog` provider.

No audio routing over Sync. Call signalling is LAN-first; text `call_state`
may fall back to the relay. If the spike fails, v1 still ships notify +
dial-out + history. Native rebuild.

**Spike notes (2026-12-31):** `TelecomManager.acceptRingingCall()` and
`endCall()` were deprecated in API 29. Current docs point companion apps at
`InCallService` and call-screening apps at `CallScreeningService`.
`InCallService` is bound for the default dialer (or a privileged companion).
`CallScreeningService` can reject some calls on newer APIs but cannot answer,
and it is a user-granted screening role, not a silent extra. Taking the
default-dialer role is an explicit non-goal. **Decision:** spike failed for
answer/decline without that role. v1 ships ringing notify + dial-out +
history only. The desktop toast has no decline button.

### N7. Resumable transfers, bandwidth caps and scheduling — **M/L** (promoted C4) — done

`file_offer` carries an optional `offset` resume token; receivers ACK with
`file_ack` (`offset` + chunk bitmap). Dropped transfers re-offer the same
`transferId` and continue. Settings: **LAN only for files** and an over-relay
bandwidth cap. Soft cap stays 100 MiB. Both sides must still be online for
chunked files over the relay. Prerequisite for reliable N4 photo backup.

---

## F. Later — polish, KDE remainder, research

### N2b. Camera photo / scan — **M/L** (B3 camera half)

`camera_capture` request; image returns through the existing clipboard/file
path. Explicit per-request phone consent UI. Document-scan deferred. Native
rebuild. Not in Now; Phone Link camera is useful after N2 toggles.

### Connection Doctor — **S/M**

Read-only diagnostics panel plus `isync doctor`: LAN socket, relay hello,
firewall hint, permissions checklist, RTT. List checks before any auto-fix.
No new payloads; reuse `status` / ping data already on both clients.

### Timeline v1 — **M**

Unified searchable activity list built from existing history / file /
notification stores. No new payloads. Desktop History tab is the natural
home; mobile Home can show a shorter recent list.

### Handoff v2 — **S/M**

Optional timestamp/position on `share_url` for video/maps. Desktop and phone
open at position where the target app supports it, otherwise a normal open.
Still subject to the `http(s)` URL allowlist.

### Two-way folder sync conflicts — **M**

Bidirectional folder pair with conflict-copy naming. Builds on N7 resume.
Phone→PC already supports subfolders (`relativePath`); PC→phone uses the SAF
tree. Never silently overwrite a file that changed on both sides.

### Research-only (no Now commitment)

- **Per-app phone windows / mirror with input+audio.** Local scrcpy only
  (including a `--new-display` spike). Never stream H.264 over the relay.
  Requires privileged Android access; keep behind a spike, not a committed
  Now item.
- **PC-from-phone lock/sleep + touchpad/presentation.** LAN-only, no relay.
  Keyboard typing already exists; pointer control does not.

---

## Priority matrix

Completed A1–A6, B1, B2, B5, C3, and C5 are omitted here; they remain in Done.

| Order | Feature                     | Effort | Reuses                           | New protocol payload? |
| ----- | --------------------------- | ------ | -------------------------------- | --------------------- |
| 1     | N1 Media session control    | M/L    | invx-notify / session fan-out    | yes                   |
| 2     | N2 Phone quick controls     | M      | speak_text opt-in, camera module | yes                   |
| 3     | N3 Notification actions     | done   | notification_reply + invx-notify | yes                   |
| 4     | N4 Photos browser + backup  | done   | file_* + folder-sync ledger      | list/status only      |
| 5     | N5 Messages inbox v1        | L      | notification reply path          | yes                   |
| 6     | N6 Calls v1 + Telecom spike | L      | notifications + phone intents    | yes                   |
| 7     | N7 Resumable transfers      | M/L    | file_offer / file_chunk          | yes (offset/ACK)      |
| 8     | Connection Doctor           | S/M    | ping/RTT/status                  | no                    |
| 9     | Timeline v1                 | M      | history / files / notifications  | no                    |
| 10    | Handoff v2                  | S/M    | share_url                        | optional fields       |
| 11    | N2b Camera photo            | M/L    | clipboard/file path              | yes                   |
| 12    | B6 One-time location        | M      | parseAllowedUrl                  | yes                   |
| 13    | C1 Plugin system            | L      | allowlisted executors            | no                    |
| 14    | C2 Remote terminal          | L      | Termux bridge                    | yes                   |
| 15    | D1 Installer + release      | M      | Tauri / EAS                      | no                    |

## Suggested execution order

1. **Phone Link daily-driver** (N1–N3): media HUD, phone toggles, richer
   notifications. Each behind its own opt-in; update `docs/protocol.md` in the
   same PR.
2. **Content + reach** (N7, then N4–N6): resume first so photo backup is
   reliable; messages and calls follow, with SMS/call permission degradation
   documented.
3. **Polish from existing stores** (Doctor, Timeline, Handoff v2).
4. **KDE remainder** (N2b, B6, C1, C2): still opt-in; C2 stays off the relay.
5. **Ship** (D1–D5): bundle, localise, verify. Research spikes stay unscheduled
   until a spike note says they are possible without breaking trust rules.

## Risks

- SMS, call, and photo permissions may be denied or OEM-restricted. Every item
  needs a graceful degraded mode (notifications-only inbox, manual file pick,
  settings deep links).
- Relay caps make photos and files LAN-preferred. The UI must say so instead
  of failing silently.
- Answering calls and per-app windows may prove impossible without
  default-dialer or elevated grants. Hence spike-first items with a shippable
  v1 that does not depend on the spike outcome.

## Agent ownership when these are implemented

Per the project's toolchain, the work splits cleanly across specialists:

- **build / general implementer** — owns protocol payloads and shared code in
  `packages/protocol`, the Tauri commands in `src-tauri/src`, CLI changes in
  `apps/cli`, workers, and any new `plugins/` workspace. Runs `bun check`,
  `bun lint`, `bun fmt`, `bun test` after each slice.
- **frontend-specialist** — owns the desktop React UI (`App.tsx`, History /
  Connection / Commands / Send tabs, themes) and the mobile screens/components
  (`HomeScreen.tsx`, `SettingsScreen.tsx`, `TabBar.tsx`), including accessibility
  (D3) and mobile-first performance.
- **tester** — owns new unit/integration tests for each payload (mirroring
  `session.test.ts`, `relay.test.ts`, `adbDevices.test.ts`) and the loopback E2E
  harness (D4); verifies on `bun test` before any completion claim.
- **docs-specialist** — owns `docs/protocol.md`, `docs/architecture.md`,
  `README.md`, `Plan.md` roadmap updates and the Windows installer / EAS
  release notes (D1) once behaviour lands.
- **code-reviewer** — reviews every PR that touches crypto/pairing, relay
  limits, remote-command allowlists, SAF path handling or clipboard security;
  checks that opt-in gates and caps are preserved and that no plaintext/
  unsafe-scheme regression is introduced.

This document is a suggestions catalogue. The shippable queue is
[`ROADMAP.md`](ROADMAP.md) (Phone Link N1–N7 in Now). Pick the next Now item
to turn it into a work item.
