# Roadmap

Shippable work queue. Detailed feature notes live in [`suggestions.md`](suggestions.md).

Target: Phone Link daily-driver parity first (messages, calls, photos, media,
phone controls), KDE Connect power-user features second.

## Now

## Later

- [ ] C1. Plugin / custom-command system
- [ ] D2. Localisation (English + German)
- [ ] D3. Accessibility & keyboard navigation pass
- [ ] Research: per-app phone windows / mirror with input+audio (local scrcpy only)
- [ ] Research: PC-from-phone lock/sleep + touchpad/presentation (LAN only)
- [ ] Share: Interactive remote terminal announcement (draft in SHARE.md)
- [ ] Share: Phone quick controls announcement (draft in SHARE.md)
- [ ] Share: Notification actions announcement (draft in SHARE.md)
- [ ] Share: Photos browser announcement (draft in SHARE.md)
- [ ] Share: Calls v1 announcement (draft in SHARE.md)

## Done

- [x] N2b. Camera photo (per-request consent, `file_*` purpose `camera`;
      document scan still out of scope)
- [x] B6. One-time location share (foreground fix, fail-closed status)
- [x] C2. Interactive remote terminal (PC → phone Termux PTY, LAN only,
      separate opt-in gates, native rebuild)
- [x] Two-way folder sync with conflict copies (opt-in both sides, LAN only,
      deletions not propagated in v1)
- [x] Connection Doctor (read-only diagnostics + `isync doctor`)
- [x] Timeline v1 (unified activity from existing stores)
- [x] Handoff v2 (optional timestamp on `share_url`)
- [x] N6. Calls v1 + Telecom spike
- [x] N5. Messages inbox v1 (SMS/MMS + chat notifications)
- [x] N4. Photos browser + photo backup
- [x] N3. Notification actions, dismiss sync, OTP copy
- [x] N7. Resumable transfers, bandwidth caps and scheduling (promoted C4)
- [x] N2. Phone quick controls: torch, DND, ringer, volume, brightness
- [x] N1. Media session control (promoted B4)
- [x] A1. Clipboard history: search, pin/favourites, retention settings
- [x] A3. Connection quality (RTT) indicator
- [x] A4. `isync --json` + shell completions
- [x] A5. Windows "Send to phone" context menu + drag-and-drop
- [x] A6. Biometric/quick unlock for the secrets vault
- [x] B1. Device status telemetry (battery, charging)
- [x] B2. "Speak on phone" (TTS)
- [x] B5. Interactive notification replies
- [x] A2. Device nicknames, colours and status in the tray
- [x] C5. Clipboard rules / auto-actions
- [x] C3. Pairing with a short authentication string (SAS)
- [x] Share clipboard history search/pin: free announcement draft in SHARE.md
- [x] D5. Relay observability (`/health?deviceId=` diagnostic counters)
- [x] D4. Loopback API verification (control.rs validation tests + `isync` stub harness)
- [x] D1. Shipping config: `desktop:installer`, EAS profiles, env-gated Android signing (no secrets committed; v0.1.9 still has no APK asset)
