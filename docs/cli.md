# `isync` CLI

`isync` talks to the running desktop app over its loopback control API
(`http://127.0.0.1:17392`). Clipboard `get`/`set` are the exception: they
work directly against the OS clipboard without the app.

Run it from the repo root, or install a global shim once:

```bash
bun run isync -- status                  # from the repo root
bun link --cwd apps/cli                  # optional: provides `isync` on PATH
isync status
```

## Global flags

| Flag                   | Meaning                                                                                                                                                                                                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--json`               | Machine-readable JSON for `status`, `doctor`, `peers`, `notes list`, `clipboard history`, `media`, `phone`, `messages`, `calls`, `location`, `camera`. It may appear **anywhere** in the command line (`isync --json peers` and `isync peers --json` are the same). |
| `--help`, `-h`, `help` | Print usage and exit 0. Bare `isync` prints usage and exits 1.                                                                                                                                                                                                      |

Exit codes: `0` success · `1` usage error or a failed request · `2` desktop
app not reachable on `127.0.0.1:17392` (start involvex Sync first).

Several commands fall back to stdin when their text argument is omitted
(`clipboard set`, `speak`, `share`, `file`, `remote`, `keyboard type`,
`messages send`, `notes add` body).

## Commands

### Status, window, peers

```bash
isync status              # desktop + peer status (port, peer, RTT, battery)
isync --json status       # same, as JSON
isync doctor              # read-only LAN / relay / RTT / firewall checks
isync --json doctor       # same, as JSON (`overall` + `checks[]`)
isync show                # bring the desktop window forward
isync peers               # list paired peers (● connected, ○ not)
isync --json peers        # peers as a JSON array
isync peer use <deviceId> # select the active peer
```

`status` JSON includes `ok`, `control`, `peerConnected`, `peerAddr`,
`listening`, `lanPort`, `windowVisible`, `activePeerId`, `activePeerRttMs`,
`activePeerBatteryPercent`, `activePeerCharging`, `activePeerPath`
(`lan`/`relay`), and `peerCount`.

### Notes

```bash
isync notes list                     # id, title, body preview
isync --json notes list
isync notes add "Title" "body"       # body may be piped via stdin
```

### Files & remote commands

```bash
isync file C:\path\to\file.pdf       # send a file to the active peer
isync remote termux "pm list packages | head"   # phone Termux (phone opt-in)
isync remote pwsh "Get-Date"                    # PowerShell via the desktop app (403 if Allow remote PowerShell is off)
```

Remote commands are opt-in on the receiving device and capped (2000 chars).

### Clipboard

```bash
isync clipboard get                  # print OS clipboard (no app needed)
isync clipboard set "hello from PC"  # set OS clipboard (stdin if no text)
isync clipboard push                 # OS clipboard → phone
isync clipboard history              # shared text history
isync clipboard history --query foo  # case-insensitive filter (--query=foo works too)
isync --json clipboard history       # {"query": "...", "entries": [{id, text, updatedAt}]}
isync clipboard resend <id>          # resend one history row to the phone
```

Receiving a history row never writes the OS clipboard — `resend` (or Copy in
the History tab) is what applies it.

### Share, find, speak

```bash
isync share https://example.com  # http(s) only, no embedded credentials
isync share https://youtu.be/dQw4w9wgGcQ --at 90  # optional video start offset
isync find                       # ring the phone (find-phone overlay)
isync speak "hello from PC"      # phone TTS (needs the phone's Termux opt-in; stdin works too)
```

### Messages, calls, media, phone quick controls

```bash
isync messages                          # list phone SMS/MMS threads (+ chat notifications)
isync --json messages
isync messages send 5550100 "hi"        # send an SMS (phone opt-ins required)
isync calls                             # list recent phone calls (refreshes first)
isync --json calls
isync call 5550100                      # dial a number on the phone
isync media                             # now playing on the phone
isync --json media
isync media play|pause|play_pause|next|prev|volume_up|volume_down
isync phone                             # torch / DND / ringer / volume / brightness state
isync --json phone
isync phone torch on|off|toggle
isync phone dnd on|off
isync phone ringer silent|vibrate|normal
isync phone volume <0-100>|up|down
isync phone brightness <0-100>
isync location                          # one-shot phone location (opt-in both sides)
isync --json location
isync camera                            # consented still capture; prefers LAN
isync --json camera
```

These buttons fail closed: without the matching phone opt-in (and Android
grants for DND/brightness) they report an error instead of silently doing
nothing. `calls`/`call` additionally need **Share calls with PC** on the
phone and **Show phone calls** on the desktop; answering/declining stays on
the phone and no call audio is streamed.

### Keyboard, screenshot, mirror

```bash
isync keyboard type "hello"      # typing requires the phone IME/a11y path
isync keyboard key enter         # enter|backspace|tab|escape|arrow_left|arrow_right|arrow_up|arrow_down|delete
isync screenshot                 # ADB screencap → PC clipboard image
isync mirror start|stop          # local scrcpy mirror
isync escrcpy open               # open Escrcpy GUI for the selected device
```

`mirror`/`escrcpy`/`screenshot` use your local `adb`/`scrcpy` and never
travel over the Sync relay.

### Shell completions

Completions print a script and do **not** need the desktop app:

```bash
isync completions powershell     # also: pwsh, bash, zsh
```

```powershell
# PowerShell — current session only
isync completions powershell | Out-String | Invoke-Expression
# PowerShell — persist in your profile
isync completions powershell | Add-Content $PROFILE
```

```bash
# Bash
source <(isync completions bash)

# Zsh
source <(isync completions zsh)
```

Checked-in copies live in `scripts/completions/` and are regenerated with
`bun run scripts/generate-isync-completions.ts`. Both the completions and
this reference are generated from one command tree
(`apps/cli/src/commandTree.ts`), so they cannot drift apart.

## Requires the desktop app?

`status`, `show`, `peers`, `peer use`, `notes`, `file`, `remote`, `share`,
`find`, `speak`, `messages`, `calls`, `call`, `media`, `phone`, `keyboard`,
`screenshot`,
`mirror`, `escrcpy`, and `clipboard push/history/resend` need the app
running. `clipboard get/set` and `completions` work without it. If the app
is not reachable the CLI exits with code `2` and prints the loopback URL it
tried.
