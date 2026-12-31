import type { CallLogRef, CallStatePayload } from "@involvex/protocol";

const MAX_LOCAL_CALLS = 48;

export function callDisplayName(row: {
  name?: string;
  number: string;
}): string {
  const name = row.name?.trim();
  if (name) return name;
  const number = row.number.trim();
  return number || "Unknown";
}

/** Dedupe ringing toasts: same number + ringing within a few seconds. */
export function shouldToastRinging(
  prev: CallStatePayload | null,
  next: CallStatePayload,
): boolean {
  if (next.phase !== "ringing") return false;
  if (!prev || prev.phase !== "ringing") return true;
  if (prev.number !== next.number) return true;
  return Math.abs(next.ts - prev.ts) >= 4_000;
}

export function mergeCallLog(
  prev: CallLogRef[],
  page: CallLogRef[],
): CallLogRef[] {
  const byId = new Map<string, CallLogRef>();
  for (const row of [...page, ...prev]) {
    if (!byId.has(row.id)) byId.set(row.id, row);
  }
  return [...byId.values()]
    .sort((a, b) => b.date - a.date)
    .slice(0, MAX_LOCAL_CALLS);
}
