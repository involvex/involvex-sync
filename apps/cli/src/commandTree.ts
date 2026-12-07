/**
 * Single source of truth for isync subcommands / flags.
 * Completion generators under scripts/ import this (via Bun) so they cannot drift.
 */

export const GLOBAL_FLAGS = ["--json", "--help", "-h", "help"] as const;

/** Top-level commands and nested subcommands for completions. */
export const COMMAND_TREE: Record<string, { subs?: string[]; flags?: string[] }> =
  {
    status: {},
    show: {},
    find: {},
    share: {},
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
  };

export const TOP_LEVEL_COMMANDS = Object.keys(COMMAND_TREE);

/** Commands that support machine-readable `--json` output. */
export const JSON_COMMANDS = [
  "status",
  "peers",
  "notes",
  "clipboard",
] as const;
