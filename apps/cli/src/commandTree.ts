/**
 * Single source of truth for isync subcommands / flags.
 * Completion generators under scripts/ import this (via Bun) so they cannot drift.
 */

export const GLOBAL_FLAGS = ["--json", "--help", "-h", "help"] as const;

/** Top-level commands and nested subcommands for completions. */
export const COMMAND_TREE: Record<
  string,
  { subs?: string[]; flags?: string[] }
> = {
  status: {},
  doctor: {},
  show: {},
  find: {},
  speak: {},
  messages: { subs: ["send"] },
  calls: {},
  call: {},
  media: {
    subs: [
      "play",
      "pause",
      "play_pause",
      "next",
      "prev",
      "volume_up",
      "volume_down",
    ],
  },
  phone: {
    subs: ["torch", "dnd", "ringer", "volume", "brightness"],
  },
  location: {},
  camera: {},
  share: { flags: ["--at"] },
  peers: {},
  peer: { subs: ["use"] },
  notes: { subs: ["list", "add"] },
  file: {},
  remote: { subs: ["termux", "pwsh"] },
  clipboard: {
    subs: ["get", "set", "push", "history", "resend"],
    flags: ["--query"],
  },
  keyboard: { subs: ["type", "key"] },
  screenshot: {},
  mirror: { subs: ["start", "stop"] },
  escrcpy: { subs: ["open"] },
  completions: { subs: ["powershell", "pwsh", "bash", "zsh"] },
};

export const TOP_LEVEL_COMMANDS = Object.keys(COMMAND_TREE);

/** Commands that support machine-readable `--json` output. */
export const JSON_COMMANDS = [
  "status",
  "doctor",
  "peers",
  "notes",
  "clipboard",
  "media",
  "messages",
  "calls",
  "phone",
  "location",
  "camera",
] as const;
