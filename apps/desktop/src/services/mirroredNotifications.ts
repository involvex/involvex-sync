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
  };
  const without = list.filter((item) => item.id !== row.id);
  return [row, ...without].slice(0, MAX_MIRRORED_NOTIFICATIONS);
}
