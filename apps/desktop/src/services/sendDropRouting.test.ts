import { describe, expect, test } from "bun:test";
import {
  parseInternetShortcutUrl,
  routeFilesystemDrop,
  routeTextDrop,
} from "./sendDropRouting";

describe("routeTextDrop", () => {
  test("accepts allowed https URL", () => {
    expect(routeTextDrop("https://example.com/path")).toEqual({
      kind: "share",
      url: "https://example.com/path",
    });
  });

  test("rejects disallowed javascript URL", () => {
    expect(routeTextDrop("javascript:alert(1)")).toEqual({
      kind: "reject",
      reason: "url_not_allowed",
    });
  });

  test("rejects empty text", () => {
    expect(routeTextDrop("   ")).toEqual({ kind: "reject", reason: "empty" });
  });
});

describe("routeFilesystemDrop", () => {
  test("routes regular file path to file send", () => {
    expect(routeFilesystemDrop("C:\\Users\\me\\doc.pdf")).toEqual({
      kind: "file",
      path: "C:\\Users\\me\\doc.pdf",
    });
  });

  test("routes .url shortcut content to share when allowed", () => {
    const shortcut = "[InternetShortcut]\r\nURL=https://kde.org/connect/\r\n";
    expect(routeFilesystemDrop("C:\\link.url", shortcut)).toEqual({
      kind: "share",
      url: "https://kde.org/connect/",
    });
  });

  test("rejects .url shortcut with unsafe URL", () => {
    const shortcut = "URL=javascript:alert(1)\r\n";
    expect(routeFilesystemDrop("C:\\bad.url", shortcut)).toEqual({
      kind: "reject",
      reason: "url_not_allowed",
    });
  });

  test("falls back to file when .url path has no parsed target", () => {
    expect(routeFilesystemDrop("C:\\empty.url", "not a shortcut")).toEqual({
      kind: "file",
      path: "C:\\empty.url",
    });
  });
});

describe("parseInternetShortcutUrl", () => {
  test("reads URL= line case-insensitively", () => {
    expect(parseInternetShortcutUrl("url=https://example.com\n")).toBe(
      "https://example.com",
    );
  });
});
