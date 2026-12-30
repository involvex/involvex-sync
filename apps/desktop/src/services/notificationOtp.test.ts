import { describe, expect, test } from "bun:test";
import { extractNotificationCode } from "./notificationOtp";

describe("extractNotificationCode", () => {
  test("reads a plain 6-digit code", () => {
    expect(extractNotificationCode("WhatsApp", "Your code is 482193")).toBe(
      "482193",
    );
  });

  test("normalizes grouped forms", () => {
    expect(extractNotificationCode("Bank", "Use 123-456 to continue")).toBe(
      "123456",
    );
    expect(extractNotificationCode("OTP", "12 34 56")).toBe("123456");
  });

  test("returns null when no code is present", () => {
    expect(extractNotificationCode("Ada", "hello there")).toBeNull();
    expect(extractNotificationCode("Update", "Version 3 is ready")).toBeNull();
  });

  test("skips a standalone 4-digit year", () => {
    expect(extractNotificationCode("Calendar", "Meeting in 2026")).toBeNull();
  });

  test("still accepts a year-shaped code next to a keyword", () => {
    expect(extractNotificationCode("Login", "Your code is 2026")).toBe("2026");
  });
});
