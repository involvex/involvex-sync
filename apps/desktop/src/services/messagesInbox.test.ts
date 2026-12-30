import { describe, expect, test } from "bun:test";
import {
  chatThreadsFromNotifications,
  mergeInboxThreads,
  upsertIncomingMessage,
} from "./messagesInbox";
import type { MirroredNotificationRow } from "./mirroredNotifications";

const chatNote: MirroredNotificationRow = {
  id: "phone:wa-1",
  from: "phone",
  title: "Ada",
  body: "on my way",
  packageName: "com.whatsapp",
  when: 20,
  notificationKey: "wa-1",
  canReply: true,
  actions: [],
};

describe("messages inbox", () => {
  test("denied SMS falls back to replyable chat notifications", () => {
    const merged = mergeInboxThreads(
      [
        {
          id: "4",
          address: "5550100",
          snippet: "hi",
          date: 30,
          unread: 0,
          kind: "sms",
        },
      ],
      [chatNote],
      true,
    );
    expect(merged).toHaveLength(1);
    expect(merged[0]?.source).toBe("chat");
    expect(merged[0]?.notificationKey).toBe("wa-1");
  });

  test("chat rows never invent SMS addresses from notification bodies", () => {
    const rows = chatThreadsFromNotifications([chatNote]);
    expect(rows[0]?.source).toBe("chat");
    expect(rows[0]?.snippet).toBe("on my way");
  });

  test("live SMS upsert is idempotent by id", () => {
    const first = upsertIncomingMessage([], {
      id: "9",
      threadId: "4",
      address: "5550100",
      body: "hi",
      date: 1,
      direction: "in",
      kind: "sms",
    });
    const row = first[0];
    if (!row) throw new Error("expected incoming row");
    const again = upsertIncomingMessage(first, row);
    expect(again).toHaveLength(1);
  });
});
