/**
 * Diagnostic counters for one pair room. Values are persisted in Durable
 * Object storage so a hibernation wake does not wipe them. They are not
 * billing-grade and may reset if storage is cleared.
 */

export type RelayCounters = {
  forwardedLive: number;
  queuedOffline: number;
  rejectedOversize: number;
  helloFailures: number;
};

export const COUNTERS_KEY = "counters";

export function emptyRelayCounters(): RelayCounters {
  return {
    forwardedLive: 0,
    queuedOffline: 0,
    rejectedOversize: 0,
    helloFailures: 0,
  };
}

function nonNegativeInt(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : 0;
}

export function readRelayCounters(raw: unknown): RelayCounters {
  if (!raw || typeof raw !== "object") return emptyRelayCounters();
  const rec = raw as Record<string, unknown>;
  return {
    forwardedLive: nonNegativeInt(rec.forwardedLive),
    queuedOffline: nonNegativeInt(rec.queuedOffline),
    rejectedOversize: nonNegativeInt(rec.rejectedOversize),
    helloFailures: nonNegativeInt(rec.helloFailures),
  };
}

export function bumpRelayCounter(
  counters: RelayCounters,
  key: keyof RelayCounters,
): RelayCounters {
  return { ...counters, [key]: counters[key] + 1 };
}
