import { describe, expect, test } from "bun:test";
import {
  CALL_STATE_MAX_AGE_MS,
  MAX_CALL_HISTORY_PAGE,
  MAX_CALL_NAME_CHARS,
  isFreshCallState,
  sanitizeCallDial,
  sanitizeCallHistory,
  sanitizeCallHistoryRequest,
  sanitizeCallNumber,
  sanitizeCallState,
} from "./types";
import {
  callDialBody,
  callHistoryBody,
  callHistoryRequestBody,
  callStateBody,
} from "./frame";

describe("call helpers", () => {
  test("history page caps limit and drops bad numbers", () => {
    const request = sanitizeCallHistoryRequest({
      requestId: "ch-1",
      offset: -3,
      limit: 99,
    });
    expect(request?.limit).toBe(MAX_CALL_HISTORY_PAGE);
    expect(request?.offset).toBe(0);

    const list = sanitizeCallHistory({
      requestId: "ch-1",
      calls: [
        {
          id: "12",
          number: "+1 555 0100",
          name: "Ada",
          date: 10,
          durationSec: 8,
          kind: "incoming",
        },
        {
          id: "13",
          number: "javascript:alert(1)",
          name: "nope",
          date: 11,
          durationSec: 0,
          kind: "missed",
        },
      ],
      total: 2,
    });
    expect(list?.calls).toHaveLength(2);
    expect(list?.calls[0]?.number).toBe("+1 555 0100");
    expect(list?.calls[1]?.number).toBe("");
  });

  test("history page never exceeds MAX_CALL_HISTORY_PAGE", () => {
    const calls = Array.from({ length: MAX_CALL_HISTORY_PAGE + 4 }, (_, i) => ({
      id: String(i + 1),
      number: "5550100",
      name: `n${i}`,
      date: i,
      durationSec: 1,
      kind: "outgoing",
    }));
    const page = sanitizeCallHistory({
      requestId: "ch-2",
      calls,
      total: calls.length,
    });
    expect(page?.calls).toHaveLength(MAX_CALL_HISTORY_PAGE);
  });

  test("dial rejects sender ids, URLs, and command strings", () => {
    expect(sanitizeCallDial({ requestId: "cd-1", number: "BANK" })).toBeNull();
    expect(
      sanitizeCallDial({ requestId: "cd-1", number: "https://evil.test" }),
    ).toBeNull();
    expect(
      sanitizeCallDial({ requestId: "cd-1", number: "5550100; rm -rf" }),
    ).toBeNull();
    expect(sanitizeCallNumber("555-0100")).toBe("555-0100");
    const dial = sanitizeCallDial({ requestId: "cd-1", number: "5550100" });
    expect(dial?.number).toBe("5550100");
  });

  test("call_state rejects malformed numbers and oversized names", () => {
    expect(
      sanitizeCallState({
        state: "ringing",
        direction: "in",
        number: "tel:5550100",
        name: "Ada",
        ts: 1,
      }),
    ).toBeNull();
    const live = sanitizeCallState({
      state: "ringing",
      direction: "in",
      number: "",
      name: "x".repeat(MAX_CALL_NAME_CHARS + 20),
      ts: 1,
    });
    expect(live?.number).toBe("");
    expect(live?.name).toHaveLength(MAX_CALL_NAME_CHARS);
  });

  test("stale call_state timestamps fail the freshness window", () => {
    const now = 1_000_000;
    expect(isFreshCallState(now, now)).toBe(true);
    expect(isFreshCallState(now - CALL_STATE_MAX_AGE_MS - 1, now)).toBe(false);
    expect(sanitizeCallState({ state: "idle", direction: "in" })).toBeNull();
  });

  test("denied history reply may be empty", () => {
    const page = sanitizeCallHistory({
      requestId: "ch-3",
      calls: [],
      total: 0,
      denied: true,
      error: "CALL_PHONE denied — grant phone permission on the phone",
    });
    expect(page?.denied).toBe(true);
    expect(page?.calls).toHaveLength(0);
    expect(page?.error).toContain("CALL_PHONE denied");
  });

  test("frame bodies round-trip sanitized payloads", () => {
    const req = callHistoryRequestBody("desk", {
      requestId: "ch-9",
      limit: 12,
    });
    expect(req?.payload.type).toBe("call_history_request");

    const history = callHistoryBody("phone", {
      requestId: "ch-9",
      calls: [
        {
          id: "4",
          number: "5550100",
          name: "Ada",
          date: 1,
          durationSec: 3,
          kind: "missed",
        },
      ],
      total: 1,
    });
    expect(history?.payload.type).toBe("call_history");

    const live = callStateBody("phone", {
      state: "ringing",
      direction: "in",
      number: "5550100",
      name: "Ada",
      ts: Date.now(),
    });
    expect(live?.payload.type).toBe("call_state");

    const dial = callDialBody("desk", {
      requestId: "cd-9",
      number: "5550100",
    });
    expect(dial?.payload.type).toBe("call_dial");
  });
});
