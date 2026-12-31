import {
  normalizeRelativePath,
  parseRelativePathSegments,
} from "./relativePath";
import { sanitizeFolderSyncHash, type FolderSyncMode } from "./types";

/**
 * Pure two-way folder-sync rules (v1).
 *
 * Consent: two-way is effective ONLY when the local watch is enabled, the
 * local user opted in, AND the peer opted in (`folder_sync_status` /
 * a `"two-way"` declaration on the send itself). Every other combination
 * is the legacy one-way behaviour, byte-for-byte on the wire.
 *
 * Conflicts: when both sides changed a file since the last-synced
 * baseline, the receiver keeps its original AND saves the incoming bytes
 * under a uniquely named conflict copy — never a silent overwrite.
 *
 * Deletions are NOT propagated in v1: a missing incoming file is always
 * `ignore-delete`, in every mode. Nothing here sends file bytes; the
 * caller keeps the existing LAN-first `file_*` transport.
 */

/** Consent inputs from both peers. All default off. */
export type FolderSyncConsent = {
  /** Local folder-sync watch toggle. */
  localEnabled: boolean;
  /** Local two-way opt-in toggle. */
  localTwoWayEnabled: boolean;
  /** Peer's two-way opt-in, from a fresh `folder_sync_status`. */
  peerTwoWayEnabled: boolean;
};

/** Effective mode after consent resolution. `"off"` = watch disabled. */
export type EffectiveFolderSyncMode = "off" | FolderSyncMode;

/**
 * Resolve the effective mode. Two-way requires local watch + local opt-in
 * + peer opt-in; anything else with the watch on stays legacy one-way.
 */
export function resolveFolderSyncMode(
  consent: FolderSyncConsent,
): EffectiveFolderSyncMode {
  if (!consent.localEnabled) return "off";
  if (consent.localTwoWayEnabled && consent.peerTwoWayEnabled) {
    return "two-way";
  }
  return "one-way";
}

/** True only for the fully consented two-way case. */
export function isFolderSyncTwoWayActive(consent: FolderSyncConsent): boolean {
  return resolveFolderSyncMode(consent) === "two-way";
}

/**
 * One side's view of a file at a synced path. `hash` is the sha256 hex of
 * the content when known; the baseline comes from the sender/receiver
 * ledger (`syncBaseHash` on the wire, or a local ledger entry).
 */
export type FolderSyncFileRef = {
  size: number;
  mtimeMs: number;
  hash?: string;
};

/**
 * Content equality: when both sides know a hash, the hash alone decides
 * (size/mtime may legitimately differ after a copy). Otherwise exact
 * size + mtime must match, which is what legacy ledgers recorded.
 */
export function folderSyncRefsEqual(
  a: FolderSyncFileRef,
  b: FolderSyncFileRef,
): boolean {
  const hashA = sanitizeFolderSyncHash(a.hash);
  const hashB = sanitizeFolderSyncHash(b.hash);
  if (hashA && hashB) return hashA === hashB;
  return a.size === b.size && a.mtimeMs === b.mtimeMs;
}

export type FolderSyncReceiveDecision =
  /** Save incoming bytes at the synced path (legacy overwrite semantics). */
  | { kind: "accept-incoming" }
  /** Incoming bytes already match the local file; nothing to save. */
  | { kind: "already-in-sync" }
  /** Only the local side changed since baseline; keep it, drop incoming. */
  | { kind: "keep-local" }
  /** Both sides changed (or both exist with no baseline); save a conflict copy. */
  | { kind: "conflict" }
  /** Incoming is a deletion. v1 never propagates deletions. */
  | { kind: "ignore-delete" };

export type FolderSyncReceiveInput = {
  mode: EffectiveFolderSyncMode;
  /** Last-synced baseline for this path, or null when never synced. */
  baseline: FolderSyncFileRef | null;
  /** Receiver's current local file, or null when absent. */
  local: FolderSyncFileRef | null;
  /** Incoming file, or null for a deletion notice. */
  incoming: FolderSyncFileRef | null;
};

/**
 * Decide what a receiver does with an incoming folder-sync file.
 *
 * - Deletion (`incoming: null`): always `ignore-delete` (v1 rule).
 * - Non-two-way modes: legacy behaviour — accept incoming and overwrite,
 *   exactly as one-way sync has always done.
 * - Two-way: fast-forward when only one side changed; identical content
 *   is a no-op; both-sided changes (including "no baseline, both exist
 *   and differ") become a conflict copy so nothing is silently lost.
 */
export function classifyFolderSyncReceive(
  input: FolderSyncReceiveInput,
): FolderSyncReceiveDecision {
  if (!input.incoming) return { kind: "ignore-delete" };
  if (input.mode !== "two-way") return { kind: "accept-incoming" };

  const { baseline, local, incoming } = input;
  if (!local) return { kind: "accept-incoming" };
  if (folderSyncRefsEqual(local, incoming)) {
    return { kind: "already-in-sync" };
  }
  if (!baseline) return { kind: "conflict" };
  if (folderSyncRefsEqual(local, baseline)) {
    return { kind: "accept-incoming" };
  }
  if (folderSyncRefsEqual(incoming, baseline)) {
    return { kind: "keep-local" };
  }
  return { kind: "conflict" };
}

export type FolderSyncReceivePlan = FolderSyncReceiveDecision & {
  /**
   * Path the receiver should save to: the conflict-copy path on
   * `conflict`, otherwise the original synced path.
   */
  saveRelativePath: string;
};

/**
 * Plan a receive: the classify decision plus, for conflicts, the unique
 * conflict-copy path (`notes/a.conflict-<ts>-<hash8>.pdf`).
 */
export function planFolderSyncReceive(
  input: FolderSyncReceiveInput & {
    relativePath: string;
    /** Epoch ms used in the conflict-copy name. Defaults to now. */
    ts?: number;
  },
): FolderSyncReceivePlan {
  const decision = classifyFolderSyncReceive(input);
  const original =
    normalizeRelativePath(input.relativePath) ??
    sanitizeFallbackBasename(input.relativePath);
  if (decision.kind !== "conflict") {
    return { ...decision, saveRelativePath: original };
  }
  const conflictPath = conflictCopyRelativePath(original, {
    ts: input.ts,
    hash: input.incoming?.hash,
  });
  return { ...decision, saveRelativePath: conflictPath };
}

function sanitizeFallbackBasename(raw: string): string {
  const parts = parseRelativePathSegments(raw);
  if (parts && parts.length > 0) return parts.join("/");
  const base = raw
    .replace(/[\\/]+/g, "_")
    .replace(/[:*?"<>|]/g, "_")
    .replace(/^\.+/, "")
    .trim();
  return base || "file.bin";
}

function conflictStamp(ts: number | undefined): string {
  if (typeof ts !== "number" || !Number.isFinite(ts) || ts <= 0) {
    return "unknown-time";
  }
  const d = new Date(ts);
  if (!Number.isFinite(d.getTime())) return "unknown-time";
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}` +
    pad(d.getUTCMilliseconds(), 3)
  );
}

function conflictHashTag(hash: string | undefined): string {
  const clean = sanitizeFolderSyncHash(hash);
  if (clean) return clean.slice(0, 8);
  if (typeof hash === "string") {
    const alnum = hash.replace(/[^0-9A-Za-z]/g, "").slice(0, 8);
    if (alnum) return alnum;
  }
  return "incoming";
}

/**
 * Unique conflict-copy path for a synced relative path: the marker is
 * inserted before the extension, in the same directory.
 * `notes/a.pdf` → `notes/a.conflict-20261231T101600000-1a2b3c4d.pdf`.
 * The `.conflict-` marker is also how watchers ignore these copies so
 * they are never synced back (see `isFolderSyncConflictCopyName`).
 */
export function conflictCopyRelativePath(
  relativePath: string,
  opts: { ts?: number; hash?: string } = {},
): string {
  const normalized =
    normalizeRelativePath(relativePath) ??
    sanitizeFallbackBasename(relativePath);
  const segments = normalized.split("/");
  const base = segments[segments.length - 1] ?? "file.bin";
  const marker = `.conflict-${conflictStamp(opts.ts)}-${conflictHashTag(opts.hash)}`;
  const dot = base.lastIndexOf(".");
  let stem = base;
  let ext = "";
  if (dot > 0) {
    stem = base.slice(0, dot);
    ext = base.slice(dot);
  }
  // Keep the final segment inside the protocol segment cap (200 chars).
  const budget = Math.max(1, 200 - marker.length - ext.length);
  if (stem.length > budget) stem = stem.slice(0, budget);
  const renamed = `${stem}${marker}${ext}`;
  const joined = [...segments.slice(0, -1), renamed].join("/");
  return normalizeRelativePath(joined) ?? renamed;
}

/** True for watcher-ignored conflict copies (`a.conflict-…pdf`). */
export function isFolderSyncConflictCopyName(name: string): boolean {
  return name.toLowerCase().includes(".conflict-");
}
