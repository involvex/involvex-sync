# Wire protocol

Version: `1`

## Cleartext body (inside AEAD)

```json
{
  "v": 1,
  "id": "hex-random",
  "from": "deviceId",
  "to": "optional-peer-id",
  "ts": 1710000000000,
  "payload": { "type": "share_url", "url": "https://example.com" }
}
```

`share_url` may carry optional `timestampSeconds` (finite whole seconds ≥ 0,
capped at 7 days). Receivers apply it only for recognised video hosts
(YouTube `t=`, Vimeo `#t=Ns`) after re-checking the `http(s)` allowlist.
Unknown hosts and older peers ignore the field and open the URL as before.
Clipboard sync still never auto-opens URLs.

Payload types: `share_url`, `clipboard_update`, `ping`, `pong`, `pair_ack`,
`termux_open_url`, `termux_clipboard_set` (legacy — receive-only; prefer
`remote_command` + `shell: "termux"`), `file_transfer`, `file_offer`,
`file_chunk`, `file_ack`, `file_done`, `file_abort`, `folder_sync_status`,
`notification_mirror`,
`notification_reply`, `notification_action`, `notification_dismiss`,
`notification_dismissed`, `keyboard_text`, `keyboard_key`, `keyboard_status`,
`find_phone`, `speak_text`, `remote_command`, `remote_command_result`,
`adb_screencap_request`,
`screen_stream`, `terminal_open`, `terminal_data`, `terminal_resize`,
`terminal_close`, `note_upsert`, `note_delete`, `secret_upsert`,
`secret_delete`, `vault_key_share`, `clipboard_history_upsert`,
`clipboard_history_delete`, `device_status`, `media_state`, `media_control`,
`phone_control`, `phone_quick_state`, `photo_list_request`, `photo_list`,
`photo_fetch`, `photo_status`, `message_status`, `message_thread_request`,
`message_thread`, `message_list_request`, `message_incoming`, `message_send`,
`message_send_result`, `message_mms_fetch`, `call_status`, `call_state`,
`call_history_request`, `call_history`, `call_dial`, `call_dial_result`,
`location_request`, `location_share`, `location_status`, `camera_capture`,
`camera_status`.

Chunked files: soft cap 100 MiB, ~64 KiB decoded chunks, `sha256` on
`file_done`. Legacy `file_transfer` remains for ≤2 MiB.

Resume (optional; older peers ignore unknown fields/types):

- `file_offer` may carry `offset` (next contiguous byte) and should carry
  `hash` (sha256 of the full file) so a re-offer can match an in-flight
  receive.
- `file_chunk` may carry `offset` (`index * 64 KiB`). Receivers still key
  chunks by `index`.
- `file_ack` (receiver → sender): `{ transferId, offset, bitmap? }`. `offset`
  is the next contiguous byte held from the start. `bitmap` is hex of
  received-chunk flags (bit _i_ = chunk _i_). Receivers ACK after the offer
  and every 8 new chunks. Senders that drop mid-transfer re-offer the same
  `transferId` and skip chunks the ACK already holds. Both sides must stay
  online for chunked files over the relay; the offline mailbox still refuses
  large frames.
- Settings **LAN only for files** keep purpose=`file` transfers on a live LAN
  socket. Clipboard images may still use the relay. An over-relay byte/sec
  cap paces chunk sends when the live path is the relay.

Optional `relativePath` on `file_offer` / `file_transfer` (e.g.
`notes/2026/a.pdf`): relative, forward slashes, no `..`, max 8 segments.
`name` stays the basename. Receivers recreate directories under the save
folder; peers that omit the field (or send an invalid path) save in the root.

`folder_sync_status`: bidirectional opt-in snapshot
`{ enabled, twoWayEnabled, ts }`. Text-sized and relay-safe; carries no
file bytes. Receivers drop samples older than
`FOLDER_SYNC_STATUS_MAX_AGE_MS` (2 minutes), so stale consent resolves
back to legacy one-way.

Optional two-way folder sync (default off; one-way pairs unchanged):

- **Consent on both sides.** Two-way is effective only when the local
  watch is on, the local user opted in, **and** the peer reports
  `twoWayEnabled: true` in a fresh `folder_sync_status`
  (`resolveFolderSyncMode`). Every other combination is the legacy
  one-way send, byte-identical on the wire.
- **Wire fields.** A two-way sender adds `folderSyncMode: "two-way"`,
  `syncBaseHash` (sha256 of its last-synced baseline for the path, when
  its ledger knows one) and `mtimeMs` to `file_offer` / `file_transfer`.
  One-way sends omit all three; older peers ignore the fields and save
  as before. Resume is unchanged: a re-offer must still match
  mode + baseline hash to reuse an in-flight assembler.
- **Conflict rule.** The receiver compares baseline, local and incoming
  content (hash when known, else size+mtime): only-remote-changed →
  accept; only-local-changed → keep local; identical → no-op; both
  sides changed (or both exist and differ with no baseline) → the
  original file stays **and** the incoming bytes are saved beside it as
  `<stem>.conflict-<UTC-stamp>-<hash8><ext>`. Nothing is silently
  overwritten in two-way mode. Watchers ignore `.conflict-` copies so
  they are never synced back.
- **Deletions are not propagated in v1.** A missing incoming file never
  deletes the local copy, in any mode. This is an explicit rule, covered
  by tests on every platform.
- **Transport.** Two-way sends are forced LAN-only at the session layer
  (declared two-way `file_*` sends refuse a relay path); the status
  snapshot is text-only like `photo_status`. No encryption changes.

Clipboard images reuse `file_transfer` / `file_offer` with
`purpose: "clipboard"` (optional `hash` = sha256 of bytes). Prefer ≤1 MiB
after compress; hard abort above 2 MiB. Receivers apply to the OS clipboard
instead of saving to the incoming-files folder. Text stays on
`clipboard_update`.

Shared text clipboard history (mesh fan-out + catch-up like notes):

- `clipboard_history_upsert` / `clipboard_history_delete` — text rows only
  (`MAX_CLIPBOARD_HISTORY` = 50, `MAX_CLIPBOARD_HISTORY_TEXT_CHARS` = 2000).
- Receiving a history row must **not** write the OS clipboard; History UI
  Copy / resend (or `isync clipboard resend`) does that.
- Image history entries stay local (filesystem path / URI) and never travel
  on this path. Live `clipboard_update` remains the current clip only.
- Client-side search, pin/favourites, and retention settings must not appear
  on the wire — keep the upsert payload to `id` / `text` / `updatedAt` only.

Legacy Termux payloads: `termux_open_url` and `termux_clipboard_set` remain
in the union so old peers do not crash, but nothing sends them. PC→phone
automation uses `remote_command` with `shell: "termux"`.

Remote commands (`remote_command` / `remote_command_result`): `shell` is
`pwsh` (phone→PC), `termux` (PC→phone via InVx Termux), or `adb`.
**`shell: "adb"` is never executed from an inbound wire frame** — local ADB
shell/screencap on the desktop is opt-in UI / Tauri only. Both `pwsh` and
`termux` require an explicit allow setting. Cap 2000 chars.

`speak_text`: PC → phone. The phone reads `text` aloud with the device TTS
engine (`MAX_SPEAK_TEXT_CHARS` = 500). Empty text is dropped. The phone
honours the frame only when **Allow remote Termux** is on — the same opt-in
as `remote_command` with `shell: "termux"`. Desktop Send and `isync speak`
use this payload.

Interactive remote terminal (`terminal_open` / `terminal_data` /
`terminal_resize` / `terminal_close`): PC → phone Termux PTY. Separate from
one-shot `remote_command`. Both the phone **Allow remote terminal** and the
desktop **Show phone terminal** gates default off. Frames travel **LAN
only** — session layers on both sides refuse a relay path, the same way
two-way folder-sync bytes stay off the relay. Older peers drop unknown
types.

| Type              | Direction  | Fields                                                                                      |
| ----------------- | ---------- | ------------------------------------------------------------------------------------------- |
| `terminal_open`   | PC → phone | `{ sessionId, cols, rows }`                                                                 |
| `terminal_data`   | both       | `{ sessionId, data }` — base64 of raw PTY bytes, ≤ `MAX_TERMINAL_DATA_BYTES` (8192) decoded |
| `terminal_resize` | PC → phone | `{ sessionId, cols, rows }`                                                                 |
| `terminal_close`  | both       | `{ sessionId, reason? }` (`reason` ≤ 200 chars)                                             |

`sessionId` is 8–64 characters. `cols` / `rows` are integers 1–1000. One
live terminal per phone. The phone launches a one-shot Python PTY daemon
inside InVx Termux (`pkg install python`) that listens on loopback
`127.0.0.1:17394` only. Native rebuild required after pulling `invx-termux`
terminal changes.

`notification_mirror`: phone → desktop. Title/body (caps 200 / 500), optional
`packageName` and `when`. Newer phones may also send `notificationKey`
(StatusBarNotification key, ≤ `MAX_NOTIFICATION_KEY_CHARS` = 256) and
`canReply: true` when the posted notification has a RemoteInput reply
action. Newer phones may also send `actions[]` (≤ `MAX_NOTIFICATION_ACTIONS`
= 3) of `{ index, label }` where `index` is the original
`Notification.actions` position and `label` is ≤
`MAX_NOTIFICATION_ACTION_LABEL_CHARS` = 40. `actions` is emitted only with
`notificationKey`. Reply actions stay on `canReply`; they are not listed in
`actions`. Older peers omit those fields and still toast as before.

`notification_reply`: PC → phone. `{ notificationKey, text, packageName? }`
with `MAX_NOTIFICATION_REPLY_CHARS` = 500. Empty key or text is dropped.
The phone honours the frame only when **Mirror to PC** is on, looks up the
still-posted notification by key, and delivers the reply through the
existing `NotificationListenerService`. Missing or expired reply actions
fail closed; the desktop does not retry.

`notification_action`: PC → phone. `{ notificationKey, actionIndex, label,
packageName? }`. Empty key or label, or an out-of-range index, is dropped.
The phone honours the frame only when **Mirror to PC** is on, re-resolves
the still-posted notification by key, and fires the action only when the
current label still matches. Ongoing notifications, missing intents, and
label mismatches fail closed.

`notification_dismiss`: PC → phone. `{ notificationKey, packageName? }`.
Same Mirror-to-PC gate. The phone cancels the still-posted notification.
Ongoing notifications fail closed.

`notification_dismissed`: phone → desktop. `{ notificationKey, packageName? }`.
Sent when a mirrored notification is removed on the phone (swipe, app
cancel, or a prior PC dismiss). Desktop drops the matching row. The
removal is idempotent; desktop does not reply on the wire.

OTP **Copy code** is desktop-local: a regex extracts a 4–8 digit code from
the mirrored title/body and writes it to the OS clipboard. The code is not
a wire field and is not stored in shared clipboard history.

`photo_list_request`: PC → phone. `{ requestId, albumId?, offset?, limit?, sinceMs? }`.
Limit is capped at `MAX_PHOTO_LIST_PAGE` (20). The phone answers only when
**Share photos with PC** is on.

`photo_list`: phone → PC. Albums and one page of photo metadata (id, name,
mime, size, takenAt, album). `denied: true` when MediaStore access is missing;
`partial: true` for Android 14 selected-photo access. No image bytes.

`photo_fetch`: PC → phone. `{ requestId, photoId, kind }` where `kind` is
`thumb` | `full` | `backup`. The phone replies on existing `file_*` frames
with purpose `photo_thumb`, `photo`, or `photo_backup`. Backup sets
`relativePath` to `YYYY/MM/name`. `backup` also requires **Photo backup to PC**.

`photo_status`: phone → PC. `{ enabled, backupEnabled, denied, partial, newestTakenAt?, ts }`.
Text-sized and relay-safe.

Photo bytes never get a new payload type. Thumbnails are capped at
`MAX_PHOTO_THUMB_BYTES` (256 KiB). Full photos and backup copies follow the
file LAN-only / relay rate policy. Large photos prefer LAN.

`location_request`: PC → phone. `{ requestId }`. Honoured only when
**Share location with PC** is on. One-shot foreground fix only — never
continuous tracking, and SSID / Wi-Fi metadata stay omitted.

`location_share`: phone → PC. `{ requestId, lat, lon, accuracyM?, timestampMs }`.
Text-sized and relay-safe. Desktop opens an `https:` OpenStreetMap URL
after the URL allowlist.

`location_status`: phone → PC. `{ requestId, error }`. Sent when the
toggle is off, permission is denied, or the fix fails. Receivers never
treat silence as success.

`camera_capture`: PC → phone. `{ requestId }`. Honoured only when
**Allow camera capture from PC** is on. The phone shows a per-request
consent prompt; timeout or decline fails closed.

`camera_status`: phone → PC. `{ requestId, ok?, error?, name? }`. Bytes
travel later on existing `file_*` frames with purpose `camera` and name
`<requestId>.jpg`. Large captures prefer LAN. Document scan and front
camera are out of scope.

`message_thread_request`: PC → phone. `{ requestId, offset?, limit? }`. Limit
is capped at `MAX_MESSAGE_THREAD_PAGE` (8). The phone answers only when
**Share messages with PC** is on.

`message_thread`: phone → PC. One page of SMS/MMS threads (`id`, `address`,
`snippet`, `date`, `unread`, `kind`). `denied: true` when `READ_SMS` is
missing. No full bodies beyond the snippet (`MAX_MESSAGE_SNIPPET_CHARS` = 120).

`message_list_request`: PC → phone. `{ requestId, threadId, offset?, limit? }`.
Limit is capped at `MAX_MESSAGE_LIST_PAGE` (12).

`message_incoming`: phone → PC. A live inbound SMS omits `requestId` and
carries one item. A list reply includes `requestId`, `threadId`, `messages[]`,
and `total`. Bodies are capped at `MAX_MESSAGE_BODY_CHARS` (500). MMS
`attachmentCount` is metadata; bytes travel later on existing `file_*` frames.
Chat apps (WhatsApp/Telegram/Signal) are **not** read from their
databases — they surface as mirrored notifications and reply via
`notification_reply`.

`message_mms_fetch`: PC → phone. `{ requestId, messageId }`. The phone
exports up to `MAX_MMS_ATTACHMENTS` (8) non-text parts and replies on
existing `file_*` frames with purpose `mms` and `relativePath`
`mms/<messageId>/<name>`. Large attachments prefer LAN and follow the file
LAN-only / relay rate policy. No new image or media payload.

`message_send`: PC → phone. `{ requestId, address, body, threadId? }`.
`address` must be a phone number. Empty body is dropped. Honoured only when
**Share messages with PC** is on and `SEND_SMS` is granted.

`message_send_result`: phone → PC. `{ requestId, ok, error? }`.

`message_status`: phone → PC. `{ enabled, denied, canSend, ts }`. Text-sized
and relay-safe. When `denied` is true the desktop inbox falls back to
replyable mirrored notifications only.

`call_history_request`: PC → phone. `{ requestId, offset?, limit? }`. Limit
is capped at `MAX_CALL_HISTORY_PAGE` (12). The phone answers only when
**Share calls with PC** is on.

`call_history`: phone → PC. One page of CallLog rows (`id`, `number`,
`name`, `date`, `durationSec`, `kind`). `denied: true` when `READ_CALL_LOG`
is missing. Numbers must be dialable or empty (withheld).

`call_state`: phone → PC. `{ state, direction, number, name, ts }` where
`state` is `idle` | `ringing` | `offhook` and `direction` is `in` | `out`.
Receivers drop samples older than `CALL_STATE_MAX_AGE_MS` (2 minutes).
Text-sized and relay-safe. No audio. LAN-first; the text notice may fall
back to the relay.

`call_dial`: PC → phone. `{ requestId, number }`. `number` must be a
dialable phone number. Honoured only when **Share calls with PC** is on
and `CALL_PHONE` is granted. The phone starts `ACTION_CALL`.

`call_dial_result`: phone → PC. `{ requestId, ok, error? }`. Denied
`CALL_PHONE` returns `ok: false` with an actionable error.

`call_status`: phone → PC. `{ enabled, denied, canDial, ts }`. Text-sized
and relay-safe. When `denied` is true the desktop hides CallLog history;
ringing notice still works if `READ_PHONE_STATE` is granted.

Answer / decline / hangup are **not** on the wire. Android 10+ requires the
default-dialer role (`InCallService`) for those actions. This app does not
take that role.

`adb_screencap_request`: phone → PC asks for a local `adb screencap`. Desktop
honours it only when Settings → “Allow phone to request ADB screenshot” is on
and a usable ADB device is present; the reply is a clipboard-purpose image
transfer (≤2 MiB), not a video stream. Independent of Sync Live vs relay —
ADB is a parallel local trust boundary.

`screen_stream`: phone → PC announces a **LAN HTTP** MJPEG watch page
(`listening`, `port`, `urls`, optional `accessToken`). Status only — **no
frames** on the encrypted WebSocket/relay. Capture requires on-device
MediaProjection consent; viewers open `http://<phone-ip>:17393/` (PIN /
token). Plain HTTP on the LAN, same trust note as cleartext `ws://` pairing.
Desktop **Open screen stream** uses the token URL while both devices share a
routable LAN; away-from-home the URL simply does not connect.

Notes / secrets (synced across every connected host):

- `note_upsert` / `note_delete` — plain title/body with soft caps
  (`MAX_NOTES`, `MAX_NOTE_*`).
- `secret_upsert` / `secret_delete` — vault-AEAD ciphertext + label/kind meta.
- `vault_key_share` — one-time 32-byte vault key bootstrap (transport-sealed).

`keyboard_status`: `{ active, mode? }` where `mode` is `ime` | `a11y` |
`none`. Older clients may omit `mode`; treat `active` alone as IME-ready.

`device_status` (phone → desktop): `{ batteryPercent` 0–100, `charging`,
`ts` }. Text-only and relay-queue friendly. Send only while the peer has
recently answered a ping (do not fill the offline mailbox). Cap outbound
rate at about once per 60 s per peer (`DEVICE_STATUS_MIN_INTERVAL_MS`).
Receivers drop samples older than ~2 minutes (`DEVICE_STATUS_MAX_AGE_MS`).
SSID / Wi‑Fi metadata is intentionally omitted (needs location permission).

`media_state` (phone → desktop): `{ title, artist, album, playback, packageName?, volumePercent?, ts }`.
`playback` is `playing` | `paused` | `stopped` | `none`. Title/artist/album cap
200 chars; artwork is omitted. Text-only and relay-queue friendly. Send only
while the peer has recently answered a ping. A changed now-playing key is sent
immediately. Unchanged now-playing is refreshed about every 30 s so receivers
do not drop a still-active session. Receivers drop samples older than ~2
minutes (`MEDIA_STATE_MAX_AGE_MS`). Phone publishes only when **Media session
control** is on (needs Notification access).

`media_control` (PC → phone): `{ action }` where `action` is `play` | `pause` |
`play_pause` | `next` | `prev` | `volume_up` | `volume_down`. The phone honours
the frame only when **Media session control** is on and a Notification
Listener is connected. Desktop Send / Settings **Show phone media** and
`isync media` use this payload.

`phone_control` (PC → phone): `{ action, percent? }`. `action` is
`torch_on` | `torch_off` | `torch_toggle` | `dnd_on` | `dnd_off` |
`ringer_silent` | `ringer_vibrate` | `ringer_normal` | `volume_up` |
`volume_down` | `volume_set` | `brightness_set`. `percent` is an integer
0–100 and is required for `volume_set` / `brightness_set`. Unknown actions
or missing/out-of-range percent are dropped. The phone honours the frame
only when **Phone quick controls** is on (a dedicated opt-in, default off).
DND and ringer also need Android notification-policy access; brightness
needs Modify system settings. Denied grants fail closed with an actionable
error — they are not silent no-ops. These controls do not require
Notification Listener access. Text-sized and relay-safe. Desktop Connection
tab, tray torch/DND, and `isync phone` use this payload.

`phone_quick_state` (phone → desktop): `{ torch, dnd, ringerMode, volumePercent?, brightnessPercent?, dndAvailable?, brightnessAvailable?, ts }`.
`ringerMode` is `silent` | `vibrate` | `normal`. Optional readings are
omitted when the phone cannot obtain them. Text-only and relay-queue
friendly. Send after a successful `phone_control` (and once when the phone
toggle is enabled while connected). Receivers drop samples older than ~2
minutes (`PHONE_QUICK_STATE_MAX_AGE_MS`). Availability flags let the
desktop show grant hints instead of guessing success.

## Signed envelope

```json
{
  "v": 1,
  "from": "deviceId",
  "nonce": "hex-24-bytes",
  "ciphertext": "hex",
  "signature": "hex-ed25519"
}
```

Signature input UTF-8: `v{version}|{from}|{nonce}|{ciphertext}`.

## LAN pairing handshake (cleartext, before sealed frames)

Plaintext JSON on the pairing WebSocket (not AEAD envelopes; no
`PROTOCOL_VERSION` bump when adding kinds):

| Kind                         | Direction       | Role                                  |
| ---------------------------- | --------------- | ------------------------------------- |
| `involvex-sync-pair-request` | phone → desktop | Offer device identity + keys          |
| `involvex-sync-pair-accept`  | desktop → phone | Accept after desktop SAS confirm      |
| `involvex-sync-pair-confirm` | phone → desktop | Phone SAS confirm; both sides may pin |
| `involvex-sync-pair-reject`  | desktop → phone | Codes differ / user cancel            |

**SAS:** `pairingSas(ed25519A, ed25519B)` — order-independent SHA-256 over the
two lowercase Ed25519 public-key hex strings joined with `|`; first 4 bytes as
big-endian uint32 mod `1_000_000`, zero-padded to 6 digits. A MITM key swap
changes the code. Keys must not be written with `savePeer` until
`pair-confirm` (desktop) / user confirm then `pair-confirm` send (phone).
Reconnect with the same `deviceId` and both public keys unchanged may skip SAS
and auto-accept. Paste/QR JSON pairing does not use this live handshake.

## Relay hello (cleartext, worker-verified)

Before the Durable Object admits a socket to a pair room (or replaces an
existing one / flushes the offline queue), the client sends:

```json
{
  "kind": "involvex-sync-relay-hello",
  "deviceId": "…",
  "roomId": "sorted-A:B",
  "ed25519PublicKey": "hex",
  "nonce": "hex",
  "ts": 1710000000000,
  "signature": "hex-ed25519"
}
```

Sign input UTF-8:
`involvex-sync-relay-hello|{deviceId}|{roomId}|{ed25519PublicKey}|{nonce}|{ts}`.
The worker pins the first verified public key per device id. Live forward
cap ≈ 256 KiB; offline queue only stores frames ≤ 8 KiB.

`from` is cleartext on purpose: with several paired devices the receiver picks
the decryption key by sender identity instead of guessing. `to` is optional;
when present it must equal the receiver's own device id or the frame is
dropped (a device in a full mesh can receive frames addressed elsewhere).

## URL allowlist

Only `http:` and `https:` without embedded credentials. `file:`, `javascript:`,
`intent:`, `data:` are rejected.
