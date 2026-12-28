import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import {
  createClipboardRule,
  evaluateClipboardRules,
  loadClipboardRules,
  saveClipboardRules,
} from "./clipboardRules";

beforeAll(() => {
  const store = new Map<string, string>();
  (globalThis as { localStorage: Storage }).localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, String(v));
    },
    removeItem: (k) => {
      store.delete(k);
    },
    clear: () => store.clear(),
    key: (i) => [...store.keys()][i] ?? null,
    get length() {
      return store.size;
    },
  };
});

beforeEach(() => {
  localStorage.clear();
});

describe("evaluateClipboardRules", () => {
  test("defaults to allow when no rules match", () => {
    expect(
      evaluateClipboardRules([], { kind: "text", text: "https://example.com" }),
    ).toEqual({ action: "allow" });
  });

  test("skips text that matches a regex", () => {
    const rule = createClipboardRule({
      id: "skip-otp",
      pattern: "^otp:",
      action: "skip",
    });
    expect(
      evaluateClipboardRules([rule], { kind: "text", text: "OTP: 123456" }),
    ).toMatchObject({ action: "skip", ruleId: "skip-otp" });
    expect(
      evaluateClipboardRules([rule], { kind: "text", text: "hello" }),
    ).toEqual({ action: "allow" });
  });

  test("does not treat a matching URL as an open action", () => {
    const rule = createClipboardRule({
      id: "urls",
      pattern: "https://",
      action: "skip",
    });
    const decision = evaluateClipboardRules([rule], {
      kind: "text",
      text: "https://example.com",
    });
    expect(decision.action).toBe("skip");
    expect(decision).not.toHaveProperty("open");
  });

  test("routes matching text to a named peer", () => {
    const rule = createClipboardRule({
      id: "route-work",
      pattern: "^work:",
      action: "route",
      targetPeerId: "peer-laptop",
    });
    expect(
      evaluateClipboardRules([rule], { kind: "text", text: "work: notes" }),
    ).toEqual({
      action: "route",
      ruleId: "route-work",
      targetPeerId: "peer-laptop",
    });
  });

  test("skips images above the rule byte cap", () => {
    const rule = createClipboardRule({
      id: "img-cap",
      kind: "image",
      action: "skip",
      maxImageBytes: 1_000_000,
    });
    expect(
      evaluateClipboardRules([rule], { kind: "image", rawBytes: 1_000_001 }),
    ).toMatchObject({ action: "skip", ruleId: "img-cap" });
    expect(
      evaluateClipboardRules([rule], { kind: "image", rawBytes: 500_000 }),
    ).toEqual({ action: "allow" });
  });

  test("ignores invalid regex instead of throwing", () => {
    const rule = createClipboardRule({
      id: "bad",
      pattern: "(",
      action: "skip",
    });
    expect(
      evaluateClipboardRules([rule], { kind: "text", text: "anything" }),
    ).toMatchObject({ action: "skip", ruleId: "bad" });
    expect(
      evaluateClipboardRules([{ ...rule, enabled: false }], {
        kind: "text",
        text: "anything",
      }),
    ).toEqual({ action: "allow" });
  });

  test("skips matching clipboard when a route rule has no target", () => {
    const rule = createClipboardRule({
      id: "no-target",
      pattern: "^work:",
      action: "route",
    });
    expect(
      evaluateClipboardRules([rule], { kind: "text", text: "work: notes" }),
    ).toMatchObject({ action: "skip", ruleId: "no-target" });
    expect(
      evaluateClipboardRules([rule], { kind: "text", text: "other" }),
    ).toEqual({ action: "allow" });
  });
});

describe("clipboard rule persistence", () => {
  test("round-trips rules in localStorage", () => {
    const saved = saveClipboardRules([
      createClipboardRule({ id: "a", pattern: "foo", action: "skip" }),
    ]);
    expect(loadClipboardRules()).toEqual(saved);
  });
});
