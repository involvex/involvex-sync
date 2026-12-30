# Changelog

## [0.1.9] - 2026-12-30

### Features

- add photos browser and camera-roll backup
- add MediaStore photos module and photo fetch
- add photo list, fetch, and status payloads

### Docs

- document photos browser and mark N4 done

## [0.1.8] - 2026-12-30

### Features

- add notification actions, dismiss, and OTP copy
- deliver notification actions and dismiss sync
- add notification action and dismiss payloads
- add phone quick controls UI, tray, and isync phone
- apply phone quick controls behind a dedicated opt-in
- add phone_control and phone_quick_state payloads
- resume dropped file transfers and cap relay speed
- add phone media session control and isync completions
- add peer nicknames and clipboard auto-sync rules
- reply to mirrored phone notifications
- speak text on the phone

### Fixes

- align clipboard rule enabled checkbox
- warn about incomplete clipboard rules and save mobile nicknames on blur

### Docs

- document notification actions and mark N3 done
- document phone quick controls and mark N2 done
- queue Phone Link daily-driver parity items

### Other

- keep isync.ts non-executable
- update expo

## [0.1.7] - 2026-12-26

### Features

- apply Deep Forest & Warm Paper M3 redesign
- require shared SAS before pinning keys
- report phone battery status to desktop peers
- finish Now queue — RTT path, isync --json, vault unlock

### Fixes

- keep non-conventional subjects intact in changelog
- point clients at live workers.dev hostname

### Other

- remove clipboard completion case
- fixed formatting

## [0.1.6] - 2026-12-07

### Features

- terminal black-and-green app icons
- add LAN HTTP screen stream with browser watch page
- A5 send-to-phone context menu and drag-drop

### Fixes

- make adaptive Sync icon black instead of white
- invoke bun native linter with --no-script
- format screenstream watch page and stop lint recursion
- use AndroidConfig.Permissions in screenstream plugin
- lint and typecheck issues; bump safe desktop deps.

### Other

- style(mobile): collapse nearWhite condition onto single line
- sync Cargo.lock package version to 0.1.5

## [0.1.5] - 2026-12-07

### Other

- prepare v0.1.4
- style: format code with prettier
- harden LAN/relay keepalive and quieter RTT status
- bump cookie

## [0.1.4] - 2026-12-06

### Fixes

- harden LAN/relay keepalive and quieter RTT status (restore relay sockets after
  hibernation, phone connected/failover, RTT sampling for badge/`isync status`)

### Other

- bump `cookie` dependency
- style: format code with prettier

## [0.1.3] - 2026-12-03

### Features

- add Send clipboard Quick Settings tile

### Fixes

- make explicit send reliable and add history Copy
- auto-load updater.key for local desktop:build

### Other

- # involvex-sync — Agent Guide
- style(mobile): format clipboard quick-tile files for CI

## [0.1.2] - 2026-12-03

### Features

- add bun run release script for desktop tags

### Fixes

- silence require-await lint in updater tests
