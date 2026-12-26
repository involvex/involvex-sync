/// <reference types="bun" />
import { beforeEach, describe, expect, mock, test } from "bun:test";

const speak = mock((_text: string) => undefined);
const stop = mock(() => Promise.resolve());

void mock.module("expo-speech", () => ({
  speak,
  stop,
}));

const { speakOnPhone } = await import("./speakText");

describe("speakOnPhone", () => {
  beforeEach(() => {
    speak.mockClear();
    stop.mockClear();
  });

  test("speaks trimmed text and stops the previous utterance", () => {
    expect(speakOnPhone("  hello  ")).toBe(true);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledWith("hello");
  });

  test("rejects empty text", () => {
    expect(speakOnPhone("   ")).toBe(false);
    expect(speak).not.toHaveBeenCalled();
  });
});
