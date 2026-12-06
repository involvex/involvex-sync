# Changelog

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
