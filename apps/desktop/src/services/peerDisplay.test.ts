import { describe, expect, test } from "bun:test";
import {
  parsePeerColor,
  peerDisplayName,
  sanitizePeerLabel,
} from "./peerDisplay";

describe("peerDisplay", () => {
  test("falls back to the pairing name when the label is empty", () => {
    expect(peerDisplayName({ name: "Pixel" })).toBe("Pixel");
    expect(peerDisplayName({ name: "Pixel", label: "  " })).toBe("Pixel");
  });

  test("uses a trimmed nickname for display", () => {
    expect(peerDisplayName({ name: "Pixel", label: "  Work phone  " })).toBe(
      "Work phone",
    );
  });

  test("caps nickname length and rejects unknown colours", () => {
    expect(sanitizePeerLabel("x".repeat(80))?.length).toBe(40);
    expect(parsePeerColor("forest")).toBe("forest");
    expect(parsePeerColor("neon")).toBeUndefined();
  });
});
