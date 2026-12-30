import {
  sanitizeNotificationActions,
  type NotificationActionRef,
} from "@involvex/protocol";

export const MAX_MIRRORED_NOTIFICATIONS = 8;

export type MirroredNotificationRow = {
  id: string;
  from: string;
  title: string;
  body: string;
  packageName?: string;
  when: number;
  notificationKey?: string;
  canReply: boolean;
  actions: NotificationActionRef[];
};

export function mirroredNotificationId(
  from: string,
  note: { notificationKey?: string; when: number; title: string },
): string {
  const key = note.notificationKey?.trim();
  if (key) return `${from}:${key}`;
  return `${from}:${note.when}:${note.title}`;
}

export function upsertMirroredNotification(
  list: MirroredNotificationRow[],
  note: {
    title: string;
    body: string;
    packageName?: string;
    when: number;
    notificationKey?: string;
    canReply?: boolean;
    actions?: NotificationActionRef[];
  },
  from: string,
): MirroredNotificationRow[] {
  const notificationKey = note.notificationKey?.trim() || undefined;
  const row: MirroredNotificationRow = {
    id: mirroredNotificationId(from, {
      notificationKey,
      when: note.when,
      title: note.title,
    }),
    from,
    title: note.title,
    body: note.body,
    packageName: note.packageName,
    when: note.when,
    notificationKey,
    canReply: Boolean(note.canReply) && Boolean(notificationKey),
    actions: notificationKey ? sanitizeNotificationActions(note.actions) : [],
  };
  const without = list.filter((item) => item.id !== row.id);
  return [row, ...without].slice(0, MAX_MIRRORED_NOTIFICATIONS);
}

/** Drop a row by originating device + StatusBarNotification key. Idempotent. */
export function removeMirroredNotification(
  list: MirroredNotificationRow[],
  from: string,
  notificationKey: string,
): MirroredNotificationRow[] {
  const key = notificationKey.trim();
  if (!key) return list;
  const id = `${from}:${key}`;
  return list.filter((item) => item.id !== id);
}
