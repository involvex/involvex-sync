import { afterEach, describe, expect, mock, test } from "bun:test";
import { executeSendDropRoute, sendTextDrop } from "./dropSend";

describe("executeSendDropRoute", () => {
  afterEach(() => {
    mock.restore();
  });

  test("posts share URL to control API", async () => {
    const fetchMock = mock(() =>
      Promise.resolve(new Response('{"ok":true}', { status: 202 })),
    );
    // @ts-expect-error test stub
    globalThis.fetch = fetchMock;

    const result = await sendTextDrop("https://example.com");
    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:17392/v1/share",
      expect.objectContaining({
        method: "POST",
        body: "https://example.com/",
      }),
    );
  });

  test("does not call fetch when URL is rejected", async () => {
    const fetchMock = mock(() =>
      Promise.resolve(new Response("no", { status: 500 })),
    );
    // @ts-expect-error test stub
    globalThis.fetch = fetchMock;

    const result = await sendTextDrop("javascript:void(0)");
    expect(result.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("posts file path to control API", async () => {
    const fetchMock = mock(() =>
      Promise.resolve(new Response('{"ok":true}', { status: 202 })),
    );
    // @ts-expect-error test stub
    globalThis.fetch = fetchMock;

    const result = await executeSendDropRoute({
      kind: "file",
      path: "C:\\x\\a.bin",
    });
    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://127.0.0.1:17392/v1/file",
      expect.objectContaining({ body: "C:\\x\\a.bin" }),
    );
  });
});
