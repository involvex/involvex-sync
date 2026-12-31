import { describe, expect, test } from "bun:test";
import { buildTimeline, filterTimeline } from "./timeline";

describe("timeline", () => {
  test("merges stores newest-first and keeps undated rows last", () => {
    const rows = buildTimeline({
      clipboard: [
        { id: "c1", text: "hello", ts: 200, direction: "in" },
        { id: "c2", text: "no-date", ts: 0, direction: "local" },
      ],
      files: [{ id: "f1", name: "shot.png", at: 300, direction: "in" }],
      notifications: [
        {
          id: "n1",
          from: "phone",
          title: "Mail",
          body: "Package arrived",
          when: 250,
        },
      ],
      messages: [
        { id: "m1", address: "5550100", snippet: "On my way", date: 100 },
      ],
      calls: [
        {
          id: "k1",
          name: "Ada",
          number: "5550100",
          date: 150,
          kind: "incoming",
        },
      ],
    });

    expect(rows.map((r) => r.id)).toEqual([
      "file:f1",
      "note:n1",
      "clip:c1",
      "call:k1",
      "msg:m1",
      "clip:c2",
    ]);
    expect(rows.at(-1)?.ts).toBeNull();
  });

  test("filter matches title, detail, and kind", () => {
    const rows = buildTimeline({
      clipboard: [{ id: "c1", text: "wifi password", ts: 1, direction: "out" }],
      files: [{ id: "f1", name: "notes.pdf", at: 2, direction: "out" }],
    });
    expect(filterTimeline(rows, "pdf").map((r) => r.id)).toEqual(["file:f1"]);
    expect(filterTimeline(rows, "CLIPBOARD").map((r) => r.id)).toEqual([
      "clip:c1",
    ]);
    expect(filterTimeline(rows, "  ")).toHaveLength(2);
  });
});
