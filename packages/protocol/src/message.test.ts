import { describe, expect, test } from "bun:test";
import {
  MAX_MESSAGE_BODY_CHARS,
  MAX_MESSAGE_LIST_PAGE,
  MAX_MESSAGE_THREAD_PAGE,
  sanitizeMessageAddress,
  sanitizeMessageIncoming,
  sanitizeMessageMmsFetch,
  sanitizeMessageSend,
  sanitizeMessageThread,
  sanitizeMessageThreadRequest,
  mmsAttachmentRelativePath,
} from "./types";
import {
  messageIncomingBody,
  messageMmsFetchBody,
  messageSendBody,
  messageThreadBody,
  messageThreadRequestBody,
} from "./frame";

describe("message helpers", () => {
  test("thread page caps limit and drops bad addresses", () => {
    const request = sanitizeMessageThreadRequest({
      requestId: "mt-1",
      offset: -3,
      limit: 99,
    });
    expect(request?.limit).toBe(MAX_MESSAGE_THREAD_PAGE);
    expect(request?.offset).toBe(0);

    const list = sanitizeMessageThread({
      requestId: "mt-1",
      threads: [
        {
          id: "12",
          address: "+1 555 0100",
          snippet: "hello",
          date: 10,
          unread: 1,
          kind: "sms",
        },
        {
          id: "13",
          address: "javascript:alert(1)",
          snippet: "nope",
          date: 11,
          unread: 0,
        },
      ],
      total: 2,
    });
    expect(list?.threads).toHaveLength(1);
    expect(list?.threads[0]?.address).toBe("+1 555 0100");
  });

  test("send rejects empty body and clips oversized text", () => {
    expect(
      sanitizeMessageSend({
        requestId: "ms-1",
        address: "5550100",
        body: "   ",
      }),
    ).toBeNull();
    const send = sanitizeMessageSend({
      requestId: "ms-1",
      address: "5550100",
      body: "x".repeat(MAX_MESSAGE_BODY_CHARS + 40),
    });
    expect(send?.body).toHaveLength(MAX_MESSAGE_BODY_CHARS);
  });

  test("live incoming needs a message; list reply may be empty", () => {
    expect(sanitizeMessageIncoming({ messages: [] })).toBeNull();
    const page = sanitizeMessageIncoming({
      requestId: "ml-1",
      threadId: "12",
      messages: [],
      total: 0,
      denied: true,
    });
    expect(page?.requestId).toBe("ml-1");
    expect(page?.denied).toBe(true);
    expect(page?.messages).toHaveLength(0);
  });

  test("list page never exceeds MAX_MESSAGE_LIST_PAGE", () => {
    const messages = Array.from(
      { length: MAX_MESSAGE_LIST_PAGE + 4 },
      (_, i) => ({
        id: String(i + 1),
        threadId: "12",
        address: "5550100",
        body: `m${i}`,
        date: i,
        direction: "in",
        kind: "sms",
      }),
    );
    const page = sanitizeMessageIncoming({
      requestId: "ml-2",
      threadId: "12",
      messages,
      total: messages.length,
    });
    expect(page?.messages).toHaveLength(MAX_MESSAGE_LIST_PAGE);
  });

  test("addresses keep sender ids and reject URLs", () => {
    expect(sanitizeMessageAddress("555-0100")).toBe("555-0100");
    expect(sanitizeMessageAddress("BANK")).toBe("BANK");
    expect(sanitizeMessageAddress("https://evil.test")).toBe("");
  });

  test("send rejects alphanumeric sender ids", () => {
    expect(
      sanitizeMessageSend({
        requestId: "ms-2",
        address: "BANK",
        body: "hi",
      }),
    ).toBeNull();
  });

  test("frame bodies round-trip sanitized payloads", () => {
    const req = messageThreadRequestBody("desk", {
      requestId: "mt-9",
      limit: 8,
    });
    expect(req?.payload.type).toBe("message_thread_request");

    const threads = messageThreadBody("phone", {
      requestId: "mt-9",
      threads: [
        {
          id: "4",
          address: "5550100",
          snippet: "hi",
          date: 1,
          unread: 0,
          kind: "sms",
        },
      ],
      total: 1,
    });
    expect(threads?.payload.type).toBe("message_thread");

    const incoming = messageIncomingBody("phone", {
      messages: [
        {
          id: "9",
          threadId: "4",
          address: "5550100",
          body: "hi",
          date: 1,
          direction: "in",
          kind: "sms",
        },
      ],
    });
    expect(incoming?.payload.type).toBe("message_incoming");

    const send = messageSendBody("desk", {
      requestId: "ms-9",
      address: "5550100",
      body: "reply",
    });
    expect(send?.payload.type).toBe("message_send");
  });

  test("mms fetch requires digit ids and builds a safe relative path", () => {
    expect(
      sanitizeMessageMmsFetch({ requestId: "mf-1", messageId: "44" }),
    ).toEqual({
      type: "message_mms_fetch",
      requestId: "mf-1",
      messageId: "44",
    });
    expect(
      sanitizeMessageMmsFetch({ requestId: "mf-1", messageId: "../x" }),
    ).toBeNull();
    expect(
      messageMmsFetchBody("desk", { requestId: "mf-2", messageId: "9" })
        ?.payload,
    ).toEqual({
      type: "message_mms_fetch",
      requestId: "mf-2",
      messageId: "9",
    });
    expect(mmsAttachmentRelativePath("9", "../pic.jpg")).toBe("mms/9/_pic.jpg");
    expect(mmsAttachmentRelativePath("9", "a/b.png")).toBe("mms/9/a_b.png");
  });
});
