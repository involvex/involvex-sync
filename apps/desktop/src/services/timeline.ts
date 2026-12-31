/** Unified local activity list built from stores the desktop already keeps. */

export type TimelineKind =
  "clipboard" | "file" | "notification" | "message" | "call";

export type TimelineEntry = {
  id: string;
  kind: TimelineKind;
  /** Epoch ms. `null` when the source row has no usable timestamp. */
  ts: number | null;
  title: string;
  detail: string;
  peerId?: string;
};

export type TimelineClipboardRow = {
  id: string;
  text: string;
  ts: number;
  direction: string;
  kind?: string;
};

export type TimelineFileRow = {
  id: string;
  name: string;
  at: number;
  direction: string;
};

export type TimelineNotificationRow = {
  id: string;
  from: string;
  title: string;
  body: string;
  when: number;
};

export type TimelineMessageRow = {
  id: string;
  address: string;
  snippet: string;
  date: number;
};

export type TimelineCallRow = {
  id: string;
  name: string;
  number: string;
  date: number;
  kind: string;
};

export type TimelineSources = {
  clipboard?: TimelineClipboardRow[];
  files?: TimelineFileRow[];
  notifications?: TimelineNotificationRow[];
  messages?: TimelineMessageRow[];
  calls?: TimelineCallRow[];
};

function usableTs(value: number): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : null;
}

function clipTitle(text: string, kind?: string): string {
  if (kind === "image") return "Clipboard image";
  const trimmed = text.trim();
  if (!trimmed) return "Clipboard";
  return trimmed.length > 80 ? `${trimmed.slice(0, 80)}…` : trimmed;
}

/**
 * Newest dated rows first. Rows without a usable timestamp sort last so they
 * stay visible without jumping ahead of real activity.
 */
export function buildTimeline(sources: TimelineSources): TimelineEntry[] {
  const entries: TimelineEntry[] = [];

  for (const row of sources.clipboard ?? []) {
    entries.push({
      id: `clip:${row.id}`,
      kind: "clipboard",
      ts: usableTs(row.ts),
      title: clipTitle(row.text, row.kind),
      detail: `Clipboard · ${row.direction}`,
    });
  }

  for (const row of sources.files ?? []) {
    entries.push({
      id: `file:${row.id}`,
      kind: "file",
      ts: usableTs(row.at),
      title: row.name,
      detail: row.direction === "out" ? "File sent" : "File saved",
    });
  }

  for (const row of sources.notifications ?? []) {
    entries.push({
      id: `note:${row.id}`,
      kind: "notification",
      ts: usableTs(row.when),
      title: row.title.trim() || "Notification",
      detail: row.body.trim().slice(0, 120),
      peerId: row.from,
    });
  }

  for (const row of sources.messages ?? []) {
    entries.push({
      id: `msg:${row.id}`,
      kind: "message",
      ts: usableTs(row.date),
      title: row.address.trim() || "Message",
      detail: row.snippet.trim().slice(0, 120),
    });
  }

  for (const row of sources.calls ?? []) {
    const who = row.name.trim() || row.number.trim() || "Unknown";
    entries.push({
      id: `call:${row.id}`,
      kind: "call",
      ts: usableTs(row.date),
      title: who,
      detail: `Call · ${row.kind}`,
    });
  }

  return entries.sort((a, b) => {
    if (a.ts == null && b.ts == null) return a.id.localeCompare(b.id);
    if (a.ts == null) return 1;
    if (b.ts == null) return -1;
    return b.ts - a.ts || a.id.localeCompare(b.id);
  });
}

export function filterTimeline(
  entries: TimelineEntry[],
  query: string,
): TimelineEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return entries;
  return entries.filter((entry) => {
    const hay = `${entry.kind} ${entry.title} ${entry.detail}`.toLowerCase();
    return hay.includes(q);
  });
}
