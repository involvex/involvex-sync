import { describe, expect, test } from "bun:test";
import {
  MAX_CALL_LOG_PAGE,
  sanitizeCallDial,
  sanitizeCallLog,
  sanitizeCallLogRequest,
  sanitizeCallNumber,
  sanitizeCallState,
} from "./types";
import {
  callDialBody,
  callLogBody,
  callLogRequestBody,
  callStateBody,
} from "./frame";

describe("call helpers", () => {
  test("dial rejects URLs, MMI codes, and empty numbers", () => {
    expect(sanitizeCallNumber("https://evil.test")).toBe("");
    expect(sanitizeCallNumber("*#06#")).toBe("");
    expect(
      sanitizeCallDial({ requestId: "cd-1", number: "javascript:1" }),
    ).toBeNull();
    expect(sanitizeCallDial({ requestId: "cd-1", number: "12" })).toBeNull();
    const dial = sanitizeCallDial({
      requestId: "cd-1",
      number: "+1 (555) 0100",
    });
    expect(dial?.number).toBe("+1 (555) 0100");
  });

  test("call log page caps limit and drops bad numbers", () => {
    const request = sanitizeCallLogRequest({
      requestId: "cl-1",
      offset: -2,
      limit: 99,
    });
    expect(request?.offset).toBe(0);
    expect(request?.limit).toBe(MAX_CALL_LOG_PAGE);

    const page = sanitizeCallLog({
      requestId: "cl-1",
      calls: [
        {
          id: "4",
          number: "5550100",
          name: "Ada",
          date: 10,
          durationSec: 12,
          kind: "missed",
        },
        {
          id: "5",
          number: "javascript:alert(1)",
          date: 11,
          durationSec: 0,
          kind: "in",
        },
      ],
      total: 2,
    });
    expect(page?.calls).toHaveLength(2);
    expect(page?.calls[0]?.kind).toBe("missed");
    expect(page?.calls[1]?.number).toBe("");
  });

  test("call_state requires a phase and may omit the number", () => {
    expect(
      sanitizeCallState({
        direction: "in",
        phase: "ringing",
      }),
    ).toBeNull();
    const ringing = sanitizeCallState({
      direction: "in",
      phase: "ringing",
      ts: 1,
    });
    expect(ringing?.number).toBe("");
    expect(
      sanitizeCallState({
        number: "tel:555",
        direction: "in",
        phase: "ringing",
        ts: 1,
      })?.number,
    ).toBe("");
  });

  test("frame bodies round-trip sanitized payloads", () => {
    expect(
      callLogRequestBody("desk", { requestId: "cl-9", limit: 8 })?.payload.type,
    ).toBe("call_log_request");
    expect(
      callLogBody("phone", {
        requestId: "cl-9",
        calls: [
          {
            id: "1",
            number: "5550100",
            date: 1,
            durationSec: 0,
            kind: "in",
          },
        ],
        total: 1,
      })?.payload.type,
    ).toBe("call_log");
    expect(
      callDialBody("desk", { requestId: "cd-9", number: "5550100" })?.payload
        .type,
    ).toBe("call_dial");
    expect(
      callStateBody("phone", {
        number: "5550100",
        direction: "in",
        phase: "ringing",
        ts: Date.now(),
      })?.payload.type,
    ).toBe("call_state");
  });
});
