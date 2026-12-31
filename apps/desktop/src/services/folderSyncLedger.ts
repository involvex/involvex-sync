const KEY = "invx.folderSyncLedger";

export type LedgerKey = string;

export type LedgerEntry = {
  size: number;
  mtimeMs: number;
  /** sha256 hex of the synced content (two-way sends only; legacy rows omit it). */
  hash?: string;
};

export type FolderSyncLedger = Record<LedgerKey, LedgerEntry>;

export function ledgerKey(
  relativeName: string,
  size: number,
  mtimeMs: number,
): LedgerKey {
  return `${relativeName}|${size}|${mtimeMs}`;
}

export function loadLedger(): FolderSyncLedger {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as FolderSyncLedger;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLedger(ledger: FolderSyncLedger): void {
  localStorage.setItem(KEY, JSON.stringify(ledger));
}

export function isSynced(
  ledger: FolderSyncLedger,
  relativeName: string,
  size: number,
  mtimeMs: number,
): boolean {
  const key = ledgerKey(relativeName, size, mtimeMs);
  const hit = ledger[key];
  return Boolean(hit && hit.size === size && hit.mtimeMs === mtimeMs);
}

function cleanHash(hash: string | undefined): string | undefined {
  if (!hash) return undefined;
  const trimmed = hash.trim().toLowerCase();
  return /^[0-9a-f]{64}$/.test(trimmed) ? trimmed : undefined;
}

export function markSynced(
  ledger: FolderSyncLedger,
  relativeName: string,
  size: number,
  mtimeMs: number,
  hash?: string,
): FolderSyncLedger {
  const clean = cleanHash(hash);
  const next = {
    ...ledger,
    [ledgerKey(relativeName, size, mtimeMs)]: {
      size,
      mtimeMs,
      ...(clean ? { hash: clean } : {}),
    },
  };
  // Cap growth: keep last ~500 entries by dropping oldest keys.
  const keys = Object.keys(next);
  if (keys.length > 500) {
    for (const k of keys.slice(0, keys.length - 500)) {
      delete next[k];
    }
  }
  saveLedger(next);
  return next;
}

/**
 * Last-synced baseline for one flattened name (`notes__a.pdf`), used by
 * two-way conflict detection. Picks the entry with the greatest mtime
 * (then size); legacy entries without a hash still count. Null when the
 * path was never synced through this ledger.
 */
export function baselineFor(
  ledger: FolderSyncLedger,
  relativeName: string,
): LedgerEntry | null {
  const prefix = `${relativeName}|`;
  let best: LedgerEntry | null = null;
  for (const [key, entry] of Object.entries(ledger)) {
    if (!key.startsWith(prefix)) continue;
    if (
      !entry ||
      typeof entry !== "object" ||
      !Number.isFinite(entry.size) ||
      !Number.isFinite(entry.mtimeMs)
    ) {
      continue;
    }
    const candidate: LedgerEntry = {
      size: entry.size,
      mtimeMs: entry.mtimeMs,
      ...(cleanHash(entry.hash) ? { hash: cleanHash(entry.hash) } : {}),
    };
    if (
      !best ||
      candidate.mtimeMs > best.mtimeMs ||
      (candidate.mtimeMs === best.mtimeMs && candidate.size > best.size)
    ) {
      best = candidate;
    }
  }
  return best;
}
