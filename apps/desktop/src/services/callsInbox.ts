import type { CallLogRef, CallStatePayload } from "@involvex/protocol";

export type CallRow = CallLogRef;

export function replaceCallHistory(calls: CallLogRef[]): CallRow[] {
  return [...calls];
}

export function upsertLiveCall(
  current: CallStatePayload | null,
  incoming: CallStatePayload,
): CallStatePayload {
  if (!current) return incoming;
  if (incoming.ts < current.ts) return current;
  return incoming;
}

export function formatCallLabel(state: CallStatePayload): string {
  const who = state.name.trim() || state.number.trim() || "Unknown";
  if (state.state === "ringing") return `Incoming call · ${who}`;
  if (state.state === "offhook" && state.direction === "out") {
    return `Calling · ${who}`;
  }
  if (state.state === "offhook") return `On a call · ${who}`;
  return `Call ended · ${who}`;
}

export function formatCallHistoryLine(row: CallRow): string {
  const who = row.name.trim() || row.number.trim() || "Unknown";
  return `${row.kind} · ${who}`;
}
