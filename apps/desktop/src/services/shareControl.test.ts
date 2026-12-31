import { describe, expect, test } from "bun:test";
import { parseShareControlPayload } from "./shareControl";

describe("parseShareControlPayload", () => {
  test("accepts a plain allowlisted URL", () => {
    expect(parseShareControlPayload("https://example.com/a")).toEqual({
      url: "https://example.com/a",
    });
  });

  test("accepts JSON with an optional timestamp", () => {
    expect(
      parseShareControlPayload(
        JSON.stringify({
          url: "https://youtu.be/dQw4w9wgGcQ",
          timestampSeconds: 90,
        }),
      ),
    ).toEqual({
      url: "https://youtu.be/dQw4w9wgGcQ",
      timestampSeconds: 90,
    });
  });

  test("rejects unsafe URLs and bad timestamps", () => {
    expect(parseShareControlPayload("javascript:alert(1)")).toBeNull();
    expect(
      parseShareControlPayload(
        JSON.stringify({ url: "https://example.com", timestampSeconds: -2 }),
      ),
    ).toBeNull();
  });
});
