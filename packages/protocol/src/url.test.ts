import { describe, expect, test } from "bun:test";
import {
  applyShareTimestamp,
  looksLikeUrl,
  parseAllowedUrl,
  sanitizeShareTimestampSeconds,
} from "./url";

describe("parseAllowedUrl", () => {
  test("accepts https", () => {
    expect(parseAllowedUrl("https://github.com/involvex")).toBe(
      "https://github.com/involvex",
    );
  });

  test("accepts http", () => {
    expect(parseAllowedUrl("http://example.com/path?q=1")).toBe(
      "http://example.com/path?q=1",
    );
  });

  test("extracts url from surrounding text", () => {
    expect(parseAllowedUrl("check this https://kde.org/connect please")).toBe(
      "https://kde.org/connect",
    );
  });

  test("rejects javascript", () => {
    expect(parseAllowedUrl("javascript:alert(1)")).toBeNull();
  });

  test("rejects file scheme", () => {
    expect(parseAllowedUrl("file:///etc/passwd")).toBeNull();
  });

  test("rejects intent scheme", () => {
    expect(
      parseAllowedUrl("intent://scan/#Intent;scheme=zxing;end"),
    ).toBeNull();
  });

  test("rejects credentials in url", () => {
    expect(parseAllowedUrl("https://user:pass@evil.com")).toBeNull();
  });

  test("looksLikeUrl mirrors parse", () => {
    expect(looksLikeUrl("https://a.com")).toBe(true);
    expect(looksLikeUrl("not a url")).toBe(false);
  });
});

describe("sanitizeShareTimestampSeconds", () => {
  test("accepts finite non-negative whole seconds", () => {
    expect(sanitizeShareTimestampSeconds(0)).toBe(0);
    expect(sanitizeShareTimestampSeconds(90.9)).toBe(90);
  });

  test("rejects negative, NaN, and Infinity", () => {
    expect(sanitizeShareTimestampSeconds(-1)).toBeNull();
    expect(sanitizeShareTimestampSeconds(Number.NaN)).toBeNull();
    expect(sanitizeShareTimestampSeconds(Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe("applyShareTimestamp", () => {
  test("adds t= on YouTube and youtu.be", () => {
    expect(
      applyShareTimestamp("https://www.youtube.com/watch?v=dQw4w9wgGcQ", 90),
    ).toBe("https://www.youtube.com/watch?v=dQw4w9wgGcQ&t=90");
    expect(applyShareTimestamp("https://youtu.be/dQw4w9wgGcQ", 12)).toBe(
      "https://youtu.be/dQw4w9wgGcQ?t=12",
    );
  });

  test("adds #t= on Vimeo", () => {
    expect(applyShareTimestamp("https://vimeo.com/12345", 30)).toBe(
      "https://vimeo.com/12345#t=30s",
    );
  });

  test("leaves unknown hosts unchanged", () => {
    expect(applyShareTimestamp("https://example.com/watch", 90)).toBe(
      "https://example.com/watch",
    );
  });

  test("ignores invalid timestamps and missing offsets", () => {
    expect(
      applyShareTimestamp("https://youtube.com/watch?v=abc", undefined),
    ).toBe("https://youtube.com/watch?v=abc");
    expect(applyShareTimestamp("https://youtube.com/watch?v=abc", -4)).toBe(
      "https://youtube.com/watch?v=abc",
    );
  });
});
