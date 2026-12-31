import { describe, expect, test } from "bun:test";
import {
  callDisplayName,
  mergeCallLog,
  shouldToastRinging,
} from "./callsInbox";

describe("calls inbox helpers", () => {
  test("display name prefers cached contact name", () => {
    expect(callDisplayName({ number: "5550100", name: "Ada" })).toBe("Ada");
    expect(callDisplayName({ number: "" })).toBe("Unknown");
  });

  test("ringing toast fires once per number burst", () => {
    const first = {
      type: "call_state" as const,
      number: "5550100",
      direction: "in" as const,
      phase: "ringing" as const,
      ts: 1_000,
    };
    expect(shouldToastRinging(null, first)).toBe(true);
    expect(shouldToastRinging(first, { ...first, ts: 2_000 })).toBe(false);
    expect(
      shouldToastRinging(first, { ...first, phase: "idle", ts: 3_000 }),
    ).toBe(false);
    expect(
      shouldToastRinging(first, { ...first, number: "5550199", ts: 2_000 }),
    ).toBe(true);
  });

  test("merge keeps newest unique ids and caps the list", () => {
    const merged = mergeCallLog(
      [
        {
          id: "1",
          number: "1",
          date: 1,
          durationSec: 0,
          kind: "in",
        },
      ],
      [
        {
          id: "2",
          number: "2",
          date: 5,
          durationSec: 3,
          kind: "missed",
        },
        {
          id: "1",
          number: "1",
          date: 1,
          durationSec: 0,
          kind: "in",
        },
      ],
    );
    expect(merged.map((row) => row.id)).toEqual(["2", "1"]);
  });
});
