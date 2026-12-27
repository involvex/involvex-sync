import { describe, expect, test } from "bun:test";
import {
  MAX_MIRRORED_NOTIFICATIONS,
  upsertMirroredNotification,
} from "./mirroredNotifications";

describe("upsertMirroredNotification", () => {
  test("puts the newest row first and replaces the same notification key", () => {
    const first = upsertMirroredNotification(
      [],
      {
        title: "Ada",
        body: "hi",
        when: 1,
        notificationKey: "k1",
        canReply: true,
      },
      "phone-a",
    );
    expect(first).toHaveLength(1);
    expect(first[0]?.canReply).toBe(true);

    const second = upsertMirroredNotification(
      first,
      {
        title: "Ada",
        body: "updated",
        when: 2,
        notificationKey: "k1",
        canReply: true,
      },
      "phone-a",
    );
    expect(second).toHaveLength(1);
    expect(second[0]?.body).toBe("updated");
  });

  test("canReply requires a notification key and caps the list", () => {
    let list = upsertMirroredNotification(
      [],
      { title: "No key", body: "x", when: 1, canReply: true },
      "phone-a",
    );
    expect(list[0]?.canReply).toBe(false);

    for (let i = 0; i < MAX_MIRRORED_NOTIFICATIONS + 3; i += 1) {
      list = upsertMirroredNotification(
        list,
        {
          title: `n${i}`,
          body: "x",
          when: i,
          notificationKey: `k${i}`,
          canReply: true,
        },
        "phone-a",
      );
    }
    expect(list).toHaveLength(MAX_MIRRORED_NOTIFICATIONS);
    expect(list[0]?.title).toBe(`n${MAX_MIRRORED_NOTIFICATIONS + 2}`);
  });
});
