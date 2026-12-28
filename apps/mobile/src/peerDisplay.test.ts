import { describe, expect, test } from "bun:test";
import { peerDisplayName, sanitizePeerLabel } from "./peerDisplay";

describe("peerDisplay", () => {
  test("falls back to the pairing name", () => {
    expect(peerDisplayName({ name: "Desk" })).toBe("Desk");
  });

  test("prefers a local nickname", () => {
    expect(peerDisplayName({ name: "Desk", label: "Office" })).toBe("Office");
    expect(sanitizePeerLabel("")).toBeUndefined();
  });
});
