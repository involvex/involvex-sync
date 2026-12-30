import type { MessageItemRef, MessageThreadRef } from "@involvex/protocol";
import type { MirroredNotificationRow } from "./mirroredNotifications";

export type InboxThread = MessageThreadRef & {
  source: "sms" | "chat";
  notificationKey?: string;
  packageName?: string;
  from?: string;
  canReply?: boolean;
};

const CHAT_PACKAGES = new Set([
  "com.whatsapp",
  "org.telegram.messenger",
  "org.thoughtcrime.securesms",
  "com.facebook.orca",
  "com.google.android.apps.messaging",
]);

export function isChatNotification(row: MirroredNotificationRow): boolean {
  if (row.canReply) return true;
  const pkg = row.packageName?.trim() ?? "";
  return CHAT_PACKAGES.has(pkg);
}

/** Chat threads come from mirrored notifications, never from app databases. */
export function chatThreadsFromNotifications(
  rows: MirroredNotificationRow[],
): InboxThread[] {
  return rows.filter(isChatNotification).map((row) => ({
    id: `chat:${row.id}`.slice(0, 64),
    address: row.title.slice(0, 32) || "chat",
    snippet: row.body.slice(0, 120),
    date: row.when,
    unread: 1,
    kind: "sms",
    source: "chat" as const,
    notificationKey: row.notificationKey,
    packageName: row.packageName,
    from: row.from,
    canReply: row.canReply,
  }));
}

export function smsThreadsAsInbox(threads: MessageThreadRef[]): InboxThread[] {
  return threads.map((thread) => ({ ...thread, source: "sms" as const }));
}

export function mergeInboxThreads(
  sms: MessageThreadRef[],
  notifications: MirroredNotificationRow[],
  smsDenied: boolean,
): InboxThread[] {
  const chat = chatThreadsFromNotifications(notifications);
  if (smsDenied) return chat;
  return [...smsThreadsAsInbox(sms), ...chat].sort((a, b) => b.date - a.date);
}

export function upsertIncomingMessage(
  list: MessageItemRef[],
  incoming: MessageItemRef,
): MessageItemRef[] {
  if (
    list.some((row) => row.id === incoming.id && row.kind === incoming.kind)
  ) {
    return list;
  }
  return [incoming, ...list];
}
