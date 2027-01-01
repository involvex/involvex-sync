#!/usr/bin/env bun
/**
 * isync — quick CLI for involvex Sync.
 *
 * Talks to the running desktop app over loopback HTTP (127.0.0.1:17392).
 * Clipboard get/set also work against the OS clipboard without the app.
 */

import { parseAllowedUrl } from "@involvex/protocol";
import { TOP_LEVEL_COMMANDS } from "./commandTree";
import { completionScript, parseCompletionShell } from "./completions";
import { resolveControlUrl } from "./controlUrl";

const CONTROL = resolveControlUrl(process.env.ISYNC_CONTROL_URL);

type Status = {
  ok: boolean;
  control?: boolean;
  peerConnected?: boolean;
  peerAddr?: string | null;
  listening?: boolean;
  lanPort?: number;
  windowVisible?: boolean;
  activePeerId?: string | null;
  activePeerRttMs?: number | null;
  activePeerBatteryPercent?: number | null;
  activePeerCharging?: boolean | null;
  activePeerPath?: string | null;
  peerCount?: number;
  error?: string;
};

type ControlPeer = {
  deviceId: string;
  name: string;
  label?: string | null;
  color?: string | null;
  connected: boolean;
  rttMs?: number | null;
  batteryPercent?: number | null;
  charging?: boolean | null;
};

type ControlNote = {
  id: string;
  title: string;
  body: string;
  updatedAt: number;
};

function usage(exitCode = 1): never {
  console.log(`isync — involvex Sync CLI

Usage:
  isync [--json] <command> …

Global flags:
  --json                       Machine-readable JSON for status / peers /
                               notes list / clipboard history / media / phone /
                               messages / calls / location / camera / doctor

Commands:
  isync status                 Desktop + peer status
  isync doctor                 Read-only connection checks
  isync show                   Bring the desktop window forward
  isync peers                  List paired peers
  isync peer use <id>          Select active peer
  isync notes list             List synced notes
  isync notes add <title> …    Add a note (body from rest args or stdin)
  isync file <path>            Send a file to the active peer
  isync remote termux <cmd>    Run a Termux command on the phone
  isync remote pwsh <cmd>      Run PowerShell locally via the desktop app
  isync clipboard get          Print OS clipboard
  isync clipboard set [text]   Set OS clipboard (stdin if no text)
  isync clipboard push         Push OS clipboard to the phone
  isync clipboard history [--query <text>]
                           List shared text clipboard history (optional filter)
  isync clipboard resend <id>  Resend one history row to the phone
  isync share <url> [--at <s>] Send a link to the phone (optional video offset)
  isync find                   Ring the phone
  isync speak [text]           Speak text on the phone (stdin if no text)
  isync messages               List phone SMS/MMS threads
  isync messages send <number> <text>
  isync calls                  List recent phone calls
  isync call <number>          Dial a number on the phone
  isync media                  Show phone now playing
  isync media play|pause|next|prev|play_pause|volume_up|volume_down
  isync phone                  Show phone torch / DND / ringer / volume / brightness
  isync phone torch on|off|toggle
  isync phone dnd on|off
  isync phone ringer silent|vibrate|normal
  isync phone volume <0-100>|up|down
  isync phone brightness <0-100>
  isync location               Request a one-shot phone location
  isync camera                 Request a consented phone still capture
  isync keyboard type [text]   Type text on the phone (IME or a11y)
  isync keyboard key <id>      Send a key (enter, backspace, tab, …)
  isync screenshot             ADB screencap → PC clipboard
  isync mirror start|stop      Start/stop local scrcpy mirror
  isync escrcpy open           Open Escrcpy GUI for the selected device
  isync completions powershell|pwsh|bash|zsh
                               Print a shell completion script

Requires the desktop app running for share / push / find / speak / media / messages / calls / call / phone / location / camera / keyboard / screenshot /
mirror / escrcpy / peers / notes / file / remote / status / doctor.
completions prints a script and does not need the desktop app.
`);
  process.exit(exitCode);
}

function emitJson(value: unknown): void {
  console.log(JSON.stringify(value, null, 2));
}

/** Pull global `--json` (anywhere) out of argv; return remaining positionals. */
function parseArgv(argv: string[]): { json: boolean; args: string[] } {
  let json = false;
  const args: string[] = [];
  for (const a of argv) {
    if (a === "--json") {
      json = true;
      continue;
    }
    args.push(a);
  }
  return { json, args };
}

async function control(
  method: string,
  path: string,
  body?: string,
): Promise<{ status: number; text: string }> {
  const res = await fetch(`${CONTROL}${path}`, {
    method,
    headers: body !== undefined ? { "content-type": "text/plain" } : undefined,
    body,
  });
  return { status: res.status, text: await res.text() };
}

async function requireDesktop(): Promise<Status> {
  try {
    const { status, text } = await control("GET", "/v1/status");
    if (status !== 200) {
      throw new Error(`HTTP ${status}: ${text}`);
    }
    return JSON.parse(text) as Status;
  } catch (e) {
    console.error(
      `desktop app not reachable on ${CONTROL}\nstart involvex Sync first (${String(e)})`,
    );
    process.exit(2);
  }
}

async function writeProcStdin(
  proc: ReturnType<typeof Bun.spawn>,
  text: string,
): Promise<void> {
  // Bun.FileSink typing is loose across versions; write bytes then close.
  const stdin = proc.stdin as unknown as {
    write: (data: string) => number | Promise<number>;
    end: (error?: Error) => void | Promise<void>;
  };
  if (!stdin || typeof stdin.write !== "function") {
    throw new Error("stdin not available");
  }
  await stdin.write(text);
  await stdin.end();
}

async function osClipboardGet(): Promise<string> {
  if (process.platform === "win32") {
    const proc = Bun.spawn(
      ["powershell", "-NoProfile", "-Command", "Get-Clipboard -Raw"],
      { stdout: "pipe", stderr: "pipe" },
    );
    const out = await new Response(proc.stdout).text();
    await proc.exited;
    return out.replace(/\r\n$/, "").replace(/\n$/, "");
  }
  if (process.platform === "darwin") {
    const proc = Bun.spawn(["pbpaste"], { stdout: "pipe" });
    const out = await new Response(proc.stdout).text();
    await proc.exited;
    return out;
  }
  const proc = Bun.spawn(["xclip", "-selection", "clipboard", "-o"], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const out = await new Response(proc.stdout).text();
  await proc.exited;
  return out;
}

async function osClipboardSet(text: string): Promise<void> {
  if (process.platform === "win32") {
    const proc = Bun.spawn(
      ["powershell", "-NoProfile", "-Command", "Set-Clipboard -Value $input"],
      { stdin: "pipe", stdout: "ignore", stderr: "pipe" },
    );
    await writeProcStdin(proc, text);
    const code = await proc.exited;
    if (code !== 0) {
      const err = await new Response(proc.stderr).text();
      throw new Error(err || `Set-Clipboard exit ${code}`);
    }
    return;
  }
  if (process.platform === "darwin") {
    const proc = Bun.spawn(["pbcopy"], { stdin: "pipe", stdout: "ignore" });
    await writeProcStdin(proc, text);
    await proc.exited;
    return;
  }
  const proc = Bun.spawn(["xclip", "-selection", "clipboard"], {
    stdin: "pipe",
    stdout: "ignore",
  });
  await writeProcStdin(proc, text);
  await proc.exited;
}

async function readStdin(): Promise<string> {
  if (process.stdin.isTTY) return "";
  const chunks: Uint8Array[] = [];
  for await (const chunk of process.stdin) {
    const bytes =
      chunk instanceof Uint8Array
        ? chunk
        : new Uint8Array(Buffer.from(chunk as string));
    chunks.push(bytes);
  }
  const total = chunks.reduce((n, c) => n + c.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder().decode(out).replace(/\r?\n$/, "");
}

async function main(): Promise<void> {
  const { json, args } = parseArgv(process.argv.slice(2));
  const [cmd, sub, ...rest] = args;
  if (!cmd || cmd === "-h" || cmd === "--help" || cmd === "help") {
    usage(cmd ? 0 : 1);
  }
  if (!TOP_LEVEL_COMMANDS.includes(cmd)) {
    console.error(`unknown command: ${cmd}`);
    usage();
  }

  if (cmd === "completions") {
    const shell = parseCompletionShell(sub);
    if (!shell) {
      console.error("usage: isync completions powershell|pwsh|bash|zsh");
      process.exit(1);
    }
    process.stdout.write(completionScript(shell));
    return;
  }

  if (cmd === "status") {
    const st = await requireDesktop();
    if (json) {
      emitJson(st);
      return;
    }
    const path =
      st.activePeerPath === "lan" || st.activePeerPath === "relay"
        ? st.activePeerPath
        : null;
    const peer = path
      ? `peer via ${path}${st.peerAddr && path === "lan" ? ` (${st.peerAddr})` : ""}`
      : st.peerConnected
        ? `peer connected${st.peerAddr ? ` (${st.peerAddr})` : ""}`
        : "no peer";
    const peerInfo =
      st.peerCount != null
        ? ` · ${st.peerCount} paired${st.activePeerId ? ` · active ${st.activePeerId}` : ""}`
        : "";
    const rttInfo =
      st.activePeerRttMs != null ? ` · rtt ${st.activePeerRttMs}ms` : "";
    const battInfo =
      st.activePeerBatteryPercent != null
        ? ` · battery ${st.activePeerBatteryPercent}%${st.activePeerCharging ? " charging" : ""}`
        : "";
    console.log(
      `desktop ok · lan :${st.lanPort ?? "?"} · ${peer}${peerInfo}${rttInfo}${battInfo} · window ${st.windowVisible ? "visible" : "hidden"}`,
    );
    return;
  }

  if (cmd === "doctor") {
    await requireDesktop();
    const { status, text } = await control("GET", "/v1/doctor");
    if (status >= 400) {
      console.error(text);
      process.exit(1);
    }
    if (json) {
      emitJson(JSON.parse(text));
      return;
    }
    const body = JSON.parse(text) as {
      overall?: string;
      checks?: Array<{ severity: string; title: string; detail: string }>;
    };
    console.log(`doctor ${body.overall ?? "unknown"}`);
    for (const check of body.checks ?? []) {
      console.log(`  ${check.severity} · ${check.title}: ${check.detail}`);
    }
    if (body.overall === "fail") process.exit(1);
    return;
  }

  if (cmd === "show") {
    await requireDesktop();
    const { status, text } = await control("POST", "/v1/show");
    if (status >= 400) {
      console.error(text);
      process.exit(1);
    }
    console.log("window shown");
    return;
  }

  if (cmd === "find") {
    await requireDesktop();
    const { status, text } = await control("POST", "/v1/find");
    if (status >= 400) {
      console.error(text);
      process.exit(1);
    }
    console.log("find phone sent");
    return;
  }

  if (cmd === "messages") {
    await requireDesktop();
    const action = (sub ?? "").trim().toLowerCase();
    if (!action) {
      const { status, text } = await control("GET", "/v1/messages");
      if (status >= 400) {
        console.error(text);
        process.exit(1);
      }
      if (json) {
        console.log(text);
        return;
      }
      try {
        const rows = JSON.parse(text) as Array<{
          address?: string;
          snippet?: string;
          source?: string;
        }>;
        if (!Array.isArray(rows) || rows.length === 0) {
          console.log("no phone messages");
          return;
        }
        for (const row of rows) {
          const src = row.source === "chat" ? "chat" : "sms";
          console.log(
            `${src} · ${row.address ?? "?"} · ${row.snippet ?? ""}`.trim(),
          );
        }
      } catch {
        console.log(text);
      }
      return;
    }
    if (action !== "send") {
      console.error("usage: isync messages [send <number> <text>]");
      process.exit(1);
    }
    const address = (rest[0] ?? "").trim();
    const body = rest.slice(1).join(" ").trim() || (await readStdin());
    if (!address || !body) {
      console.error("usage: isync messages send <number> <text>");
      process.exit(1);
    }
    const { status, text } = await control(
      "POST",
      "/v1/messages",
      JSON.stringify({ address, body }),
    );
    if (status >= 400) {
      console.error(text);
      process.exit(1);
    }
    console.log("sms send requested");
    return;
  }

  if (cmd === "calls") {
    await requireDesktop();
    const refresh = await control("POST", "/v1/calls");
    if (refresh.status >= 400) {
      console.error(refresh.text);
      process.exit(1);
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
    const { status, text } = await control("GET", "/v1/calls");
    if (status >= 400) {
      console.error(text);
      process.exit(1);
    }
    if (json) {
      console.log(text);
      return;
    }
    try {
      const rows = JSON.parse(text) as Array<{
        name?: string;
        number?: string;
        kind?: string;
      }>;
      if (!Array.isArray(rows) || rows.length === 0) {
        console.log("no phone calls");
        return;
      }
      for (const row of rows) {
        const who = (row.name || row.number || "?").trim();
        console.log(`${row.kind ?? "call"} · ${who}`);
      }
    } catch {
      console.log(text);
    }
    return;
  }

  if (cmd === "call") {
    await requireDesktop();
    const number = (sub ?? rest[0] ?? "").trim();
    if (!number) {
      console.error("usage: isync call <number>");
      process.exit(1);
    }
    const { status, text } = await control(
      "POST",
      "/v1/call",
      JSON.stringify({ number }),
    );
    if (status >= 400) {
      console.error(text);
      process.exit(1);
    }
    console.log("call dial requested");
    return;
  }

  if (cmd === "media") {
    await requireDesktop();
    const action = (sub ?? "").trim().toLowerCase();
    if (!action) {
      const { status, text } = await control("GET", "/v1/media");
      if (status >= 400) {
        console.error(text);
        process.exit(1);
      }
      if (json) {
        console.log(text);
        return;
      }
      try {
        const media = JSON.parse(text) as {
          title?: string;
          artist?: string;
          playback?: string;
        } | null;
        if (!media) {
          console.log("no phone media");
          return;
        }
        const title = media.title?.trim() || "Unknown title";
        const artist = media.artist?.trim();
        console.log(
          `${media.playback ?? "none"} · ${title}${artist ? ` · ${artist}` : ""}`,
        );
      } catch {
        console.log(text);
      }
      return;
    }
    const { status, text } = await control("POST", "/v1/media", action);
    if (status >= 400) {
      console.error(text);
      process.exit(1);
    }
    console.log(`media ${action} sent`);
    return;
  }

  if (cmd === "phone") {
    await requireDesktop();
    const kind = (sub ?? "").trim().toLowerCase();
    if (!kind) {
      const { status, text } = await control("GET", "/v1/phone");
      if (status >= 400) {
        console.error(text);
        process.exit(1);
      }
      if (json) {
        console.log(text);
        return;
      }
      try {
        const state = JSON.parse(text) as {
          torch?: boolean;
          dnd?: boolean;
          ringerMode?: string;
          volumePercent?: number | null;
          brightnessPercent?: number | null;
        } | null;
        if (!state) {
          console.log("no phone quick-control state");
          return;
        }
        const vol =
          state.volumePercent != null ? ` vol ${state.volumePercent}%` : "";
        const bright =
          state.brightnessPercent != null
            ? ` brightness ${state.brightnessPercent}%`
            : "";
        console.log(
          `torch ${state.torch ? "on" : "off"} · dnd ${state.dnd ? "on" : "off"} · ringer ${state.ringerMode ?? "normal"}${vol}${bright}`,
        );
      } catch {
        console.log(text);
      }
      return;
    }
    const arg = (rest[0] ?? "").trim().toLowerCase();
    let action = "";
    let percent: number | undefined;
    if (
      kind === "torch" &&
      (arg === "on" || arg === "off" || arg === "toggle")
    ) {
      action = `torch_${arg}`;
    } else if (kind === "dnd" && (arg === "on" || arg === "off")) {
      action = `dnd_${arg}`;
    } else if (
      kind === "ringer" &&
      (arg === "silent" || arg === "vibrate" || arg === "normal")
    ) {
      action = `ringer_${arg}`;
    } else if (kind === "volume" && (arg === "up" || arg === "down")) {
      action = `volume_${arg}`;
    } else if (kind === "volume" || kind === "brightness") {
      const n = Number(arg);
      if (!Number.isFinite(n) || n < 0 || n > 100) {
        console.error(
          kind === "volume"
            ? "usage: isync phone volume <0-100>|up|down"
            : "usage: isync phone brightness <0-100>",
        );
        process.exit(1);
      }
      action = kind === "volume" ? "volume_set" : "brightness_set";
      percent = Math.round(n);
    } else {
      console.error(
        "usage: isync phone [torch on|off|toggle|dnd on|off|ringer silent|vibrate|normal|volume <0-100>|up|down|brightness <0-100>]",
      );
      process.exit(1);
    }
    const body = JSON.stringify(
      percent != null ? { action, percent } : { action },
    );
    const { status, text } = await control("POST", "/v1/phone", body);
    if (status >= 400) {
      console.error(text);
      process.exit(1);
    }
    console.log(`phone ${action} sent`);
    return;
  }

  if (cmd === "location" || cmd === "camera") {
    await requireDesktop();
    const before = await control("GET", `/v1/${cmd}`);
    let beforeId: string;
    try {
      beforeId =
        (JSON.parse(before.text) as { requestId?: string } | null)?.requestId ??
        "";
    } catch {
      beforeId = "";
    }
    const post = await control("POST", `/v1/${cmd}`, "");
    if (post.status >= 400) {
      console.error(post.text);
      process.exit(1);
    }
    const deadline = Date.now() + (cmd === "camera" ? 90_000 : 50_000);
    let lastText = "";
    while (Date.now() < deadline) {
      const got = await control("GET", `/v1/${cmd}`);
      lastText = got.text;
      if (got.status >= 400) {
        console.error(got.text);
        process.exit(1);
      }
      try {
        const parsed = JSON.parse(got.text) as {
          requestId?: string;
          error?: string;
          lat?: number;
          lon?: number;
          ok?: boolean;
          path?: string;
          ts?: number;
        } | null;
        const fresh = Boolean(
          parsed?.requestId && parsed.requestId !== beforeId,
        );
        if (parsed?.error && (fresh || /is off/i.test(parsed.error))) {
          if (json) {
            console.log(got.text);
          } else {
            console.error(parsed.error);
          }
          process.exit(1);
        }
        const ready =
          cmd === "location"
            ? parsed?.lat != null && parsed?.lon != null
            : Boolean(parsed?.ok || parsed?.path);
        if (fresh && ready) {
          if (json) {
            console.log(got.text);
            return;
          }
          if (cmd === "location") {
            console.log(`${parsed?.lat}, ${parsed?.lon}`);
          } else {
            console.log(parsed?.path ?? "camera capture sent");
          }
          return;
        }
      } catch {
        /* keep polling */
      }
      await new Promise((r) => setTimeout(r, 400));
    }
    console.error(lastText || `${cmd} timed out`);
    process.exit(1);
  }

  if (cmd === "speak") {
    const textArg =
      [sub, ...rest].filter(Boolean).join(" ") || (await readStdin());
    const spoken = textArg.trim();
    if (!spoken) {
      console.error("usage: isync speak <text>");
      process.exit(1);
    }
    await requireDesktop();
    const { status, text } = await control("POST", "/v1/speak", spoken);
    if (status >= 400) {
      console.error(text);
      process.exit(1);
    }
    console.log("speak requested");
    return;
  }

  if (cmd === "share") {
    const shareArgs = [sub, ...rest].filter((value): value is string =>
      Boolean(value),
    );
    let timestampSeconds: number | undefined;
    const positional: string[] = [];
    for (let i = 0; i < shareArgs.length; i++) {
      const arg = shareArgs[i]!;
      if (arg === "--at") {
        const raw = shareArgs[++i];
        const parsed = Number(raw);
        if (!Number.isFinite(parsed) || parsed < 0) {
          console.error("usage: isync share <url> [--at <seconds>]");
          process.exit(1);
        }
        timestampSeconds = Math.floor(parsed);
        continue;
      }
      if (arg.startsWith("--at=")) {
        const parsed = Number(arg.slice("--at=".length));
        if (!Number.isFinite(parsed) || parsed < 0) {
          console.error("usage: isync share <url> [--at <seconds>]");
          process.exit(1);
        }
        timestampSeconds = Math.floor(parsed);
        continue;
      }
      positional.push(arg);
    }
    const urlArg = positional.join(" ") || (await readStdin());
    const url = parseAllowedUrl(urlArg);
    if (!url) {
      console.error("need an http(s) url");
      process.exit(1);
    }
    await requireDesktop();
    const payload =
      timestampSeconds != null
        ? JSON.stringify({ url, timestampSeconds })
        : url;
    const { status, text } = await control("POST", "/v1/share", payload);
    if (status >= 400) {
      console.error(text);
      process.exit(1);
    }
    console.log(
      timestampSeconds != null
        ? `shared ${url} @ ${timestampSeconds}s`
        : `shared ${url}`,
    );
    return;
  }

  if (cmd === "keyboard") {
    await requireDesktop();
    if (sub === "type") {
      const text = rest.join(" ") || (await readStdin());
      if (!text) {
        console.error("nothing to type — pass text or pipe stdin");
        process.exit(1);
      }
      const { status, text: body } = await control(
        "POST",
        "/v1/keyboard",
        JSON.stringify({ type: "text", text }),
      );
      if (status >= 400) {
        console.error(body);
        process.exit(1);
      }
      console.log(`typed ${text.length} chars → phone`);
      return;
    }
    if (sub === "key") {
      const key = rest[0];
      const allowed = new Set([
        "enter",
        "backspace",
        "tab",
        "escape",
        "arrow_left",
        "arrow_right",
        "arrow_up",
        "arrow_down",
        "delete",
      ]);
      if (!key || !allowed.has(key)) {
        console.error(
          "need a key id: enter | backspace | tab | escape | arrow_* | delete",
        );
        process.exit(1);
      }
      const { status, text: body } = await control(
        "POST",
        "/v1/keyboard",
        JSON.stringify({ type: "key", key }),
      );
      if (status >= 400) {
        console.error(body);
        process.exit(1);
      }
      console.log(`key ${key} → phone`);
      return;
    }
    usage();
  }

  if (cmd === "screenshot") {
    await requireDesktop();
    const { status, text } = await control("POST", "/v1/screenshot");
    if (status >= 400) {
      console.error(text);
      process.exit(1);
    }
    console.log("screenshot requested");
    return;
  }

  if (cmd === "mirror") {
    if (sub !== "start" && sub !== "stop") {
      console.error("usage: isync mirror start|stop");
      process.exit(1);
    }
    await requireDesktop();
    const { status, text } = await control("POST", "/v1/mirror", sub);
    if (status >= 400) {
      console.error(text);
      process.exit(1);
    }
    console.log(`mirror ${sub} requested`);
    return;
  }

  if (cmd === "escrcpy") {
    if (sub && sub !== "open") {
      console.error("usage: isync escrcpy open");
      process.exit(1);
    }
    await requireDesktop();
    const { status, text } = await control("POST", "/v1/escrcpy");
    if (status >= 400) {
      console.error(text);
      process.exit(1);
    }
    console.log("escrcpy open requested");
    return;
  }

  if (cmd === "peers") {
    await requireDesktop();
    const { status, text } = await control("GET", "/v1/peers");
    if (status >= 400) {
      console.error(text);
      process.exit(1);
    }
    const peers = JSON.parse(text) as ControlPeer[];
    if (json) {
      emitJson(peers);
      return;
    }
    if (peers.length === 0) {
      console.log("no peers paired");
      return;
    }
    for (const p of peers) {
      const rtt = p.rttMs != null ? `\trtt ${p.rttMs}ms` : "";
      const batt =
        p.batteryPercent != null
          ? `\tbattery ${p.batteryPercent}%${p.charging ? " charging" : ""}`
          : "";
      const shown = p.label?.trim() || p.name;
      console.log(
        `${p.connected ? "●" : "○"} ${shown}\t${p.deviceId}${rtt}${batt}`,
      );
    }
    return;
  }

  if (cmd === "peer") {
    if (sub !== "use" || !rest[0]) {
      console.error("usage: isync peer use <deviceId>");
      process.exit(1);
    }
    await requireDesktop();
    const { status, text } = await control("POST", "/v1/peer", rest[0]);
    if (status >= 400) {
      console.error(text);
      process.exit(1);
    }
    console.log(`active peer → ${rest[0]}`);
    return;
  }

  if (cmd === "notes") {
    await requireDesktop();
    if (sub === "list") {
      const { status, text } = await control("GET", "/v1/notes");
      if (status >= 400) {
        console.error(text);
        process.exit(1);
      }
      const notes = JSON.parse(text) as ControlNote[];
      if (json) {
        emitJson(notes);
        return;
      }
      if (notes.length === 0) {
        console.log("no notes");
        return;
      }
      for (const n of notes) {
        const preview = (n.body || "").replace(/\s+/g, " ").slice(0, 60);
        console.log(`${n.id}\t${n.title}${preview ? ` — ${preview}` : ""}`);
      }
      return;
    }
    if (sub === "add") {
      const title = rest[0];
      if (!title) {
        console.error("usage: isync notes add <title> [body…]");
        process.exit(1);
      }
      const bodyFromArgs = rest.slice(1).join(" ");
      const body = bodyFromArgs || (await readStdin());
      const { status, text } = await control(
        "POST",
        "/v1/notes",
        JSON.stringify({ title, body }),
      );
      if (status >= 400) {
        console.error(text);
        process.exit(1);
      }
      console.log(`note added: ${title}`);
      return;
    }
    usage();
  }

  if (cmd === "file") {
    const path = sub ?? (await readStdin());
    if (!path.trim()) {
      console.error("usage: isync file <absolute-path>");
      process.exit(1);
    }
    await requireDesktop();
    const { status, text } = await control("POST", "/v1/file", path.trim());
    if (status >= 400) {
      console.error(text);
      process.exit(1);
    }
    console.log(`file send requested: ${path.trim()}`);
    return;
  }

  if (cmd === "remote") {
    const shell = sub;
    if (shell !== "termux" && shell !== "pwsh") {
      console.error("usage: isync remote <termux|pwsh> <command…>");
      process.exit(1);
    }
    const command = rest.join(" ") || (await readStdin());
    if (!command.trim()) {
      console.error("nothing to run — pass a command or pipe stdin");
      process.exit(1);
    }
    await requireDesktop();
    const { status, text } = await control(
      "POST",
      "/v1/remote",
      JSON.stringify({ shell, command: command.trim() }),
    );
    if (status >= 400) {
      console.error(text);
      process.exit(1);
    }
    console.log(`remote ${shell} requested`);
    return;
  }

  if (cmd === "clipboard") {
    if (sub === "get") {
      const text = await osClipboardGet();
      process.stdout.write(text.endsWith("\n") ? text : `${text}\n`);
      return;
    }
    if (sub === "set") {
      const text = rest.join(" ") || (await readStdin());
      if (!text) {
        console.error("nothing to set — pass text or pipe stdin");
        process.exit(1);
      }
      await osClipboardSet(text);
      console.log(`clipboard set (${text.length} chars)`);
      return;
    }
    if (sub === "push") {
      const text = await osClipboardGet();
      if (!text) {
        console.error("clipboard empty");
        process.exit(1);
      }
      await requireDesktop();
      const { status, text: body } = await control(
        "POST",
        "/v1/clipboard",
        text,
      );
      if (status >= 400) {
        console.error(body);
        process.exit(1);
      }
      const asUrl = parseAllowedUrl(text);
      console.log(
        asUrl
          ? `pushed url ${asUrl}`
          : `pushed clipboard (${text.length} chars)`,
      );
      return;
    }
    if (sub === "history") {
      let query = "";
      for (let i = 0; i < rest.length; i++) {
        const arg = rest[i]!;
        if (arg === "--query") {
          query = rest[++i] ?? "";
          continue;
        }
        if (arg.startsWith("--query=")) {
          query = arg.slice("--query=".length);
          continue;
        }
        console.error(`unknown flag: ${arg}`);
        process.exit(1);
      }
      await requireDesktop();
      const { status, text: body } = await control(
        "GET",
        "/v1/clipboard/history",
      );
      if (status >= 400) {
        console.error(body);
        process.exit(1);
      }
      const rows = JSON.parse(body) as Array<{
        id: string;
        text: string;
        updatedAt: number;
      }>;
      const q = query.trim().toLowerCase();
      const filtered = q
        ? rows.filter((row) => row.text.toLowerCase().includes(q))
        : rows;
      if (json) {
        emitJson({ query: query.trim() || null, entries: filtered });
        return;
      }
      if (filtered.length === 0) {
        console.log(q ? "(no matches)" : "(empty)");
        return;
      }
      for (const row of filtered) {
        const preview =
          row.text.length > 80 ? `${row.text.slice(0, 80)}…` : row.text;
        console.log(`${row.id}\t${preview.replace(/\s+/g, " ")}`);
      }
      return;
    }
    if (sub === "resend") {
      const id = rest[0]?.trim();
      if (!id) {
        console.error("need a history id — run isync clipboard history");
        process.exit(1);
      }
      await requireDesktop();
      const { status, text: body } = await control(
        "POST",
        "/v1/clipboard/history/resend",
        id,
      );
      if (status >= 400) {
        console.error(body);
        process.exit(1);
      }
      console.log(`resent ${id}`);
      return;
    }
    usage();
  }

  usage();
}

main().catch((e) => {
  console.error(String(e));
  process.exit(1);
});
