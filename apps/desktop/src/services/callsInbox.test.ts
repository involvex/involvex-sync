import { describe, expect, test } from "bun:test";
import {
  formatCallHistoryLine,
  formatCallLabel,
  replaceCallHistory,
  upsertLiveCall,
} from "./callsInbox";

describe("calls inbox", () => {
  test("live call prefers the newer timestamp", () => {
    const first = upsertLiveCall(null, {
      type: "call_state",
      state: "ringing",
      direction: "in",
      number: "5550100",
      name: "Ada",
      ts: 10,
    });
    const stale = upsertLiveCall(first, {
      type: "call_state",
      state: "idle",
      direction: "in",
      number: "5550100",
      name: "Ada",
      ts: 9,
    });
    expect(stale.state).toBe("ringing");
    const next = upsertLiveCall(first, {
      type: "call_state",
      state: "offhook",
      direction: "in",
      number: "5550100",
      name: "Ada",
      ts: 11,
    });
    expect(next.state).toBe("offhook");
  });

  test("history replace and labels stay local", () => {
    const rows = replaceCallHistory([
      {
        id: "4",
        number: "5550100",
        name: "Ada",
        date: 1,
        durationSec: 3,
        kind: "missed",
      },
    ]);
    expect(rows).toHaveLength(1);
    const first = rows[0];
    if (!first) throw new Error("expected history row");
    expect(formatCallHistoryLine(first)).toBe("missed · Ada");
    expect(
      formatCallLabel({
        type: "call_state",
        state: "ringing",
        direction: "in",
        number: "5550100",
        name: "Ada",
        ts: 1,
      }),
    ).toBe("Incoming call · Ada");
  });
});
