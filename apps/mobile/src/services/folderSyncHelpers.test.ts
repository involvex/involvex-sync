import { describe, expect, test } from "bun:test";
import {
  baselineForEntry,
  isIgnoredName,
  isSyncedEntry,
  joinRelativeSegments,
  ledgerKey,
  SizeStabilizer,
  STABLE_CHECKS,
  watchLedgerName,
} from "./folderSyncHelpers";

describe("folderSyncHelpers", () => {
  test("ledgerKey joins name size mtime", () => {
    expect(ledgerKey("a.pdf", 10, 100)).toBe("a.pdf|10|100");
  });

  test("isSyncedEntry matches exact size and mtime", () => {
    const ledger = {
      [ledgerKey("a.pdf", 10, 100)]: { size: 10, mtimeMs: 100 },
    };
    expect(isSyncedEntry(ledger, "a.pdf", 10, 100)).toBe(true);
    expect(isSyncedEntry(ledger, "a.pdf", 11, 100)).toBe(false);
    expect(isSyncedEntry(ledger, "a.pdf", 10, 101)).toBe(false);
    expect(isSyncedEntry(ledger, "b.pdf", 10, 100)).toBe(false);
  });

  test("isIgnoredName matches desktop rules", () => {
    expect(isIgnoredName(".hidden")).toBe(true);
    expect(isIgnoredName("foo.tmp")).toBe(true);
    expect(isIgnoredName("bar.crdownload")).toBe(true);
    expect(isIgnoredName("Thumbs.db")).toBe(true);
    expect(isIgnoredName("report.pdf")).toBe(false);
  });

  test("isIgnoredName skips two-way conflict copies (never synced back)", () => {
    expect(isIgnoredName("a.conflict-20261231T101600000-bbbbbbbb.pdf")).toBe(
      true,
    );
    expect(isIgnoredName("conflicted.pdf")).toBe(false);
  });

  test("baselineForEntry picks newest per name, legacy rows included", () => {
    const ledger = {
      [ledgerKey("notes__a.pdf", 100, 1000)]: { size: 100, mtimeMs: 1000 },
      [ledgerKey("notes__a.pdf", 120, 2000)]: {
        size: 120,
        mtimeMs: 2000,
        hash: "B".repeat(64),
      },
      [ledgerKey("notes__b.pdf", 5, 9999)]: { size: 5, mtimeMs: 9999 },
    };
    expect(baselineForEntry(ledger, "notes__a.pdf")).toEqual({
      size: 120,
      mtimeMs: 2000,
      hash: "b".repeat(64),
    });
    expect(baselineForEntry(ledger, "nope.pdf")).toBeNull();
    expect(
      baselineForEntry(
        { [ledgerKey("x.txt", 1, 1)]: { size: 1, mtimeMs: 1 } },
        "x.txt",
      ),
    ).toEqual({ size: 1, mtimeMs: 1 });
  });

  test("joinRelativeSegments builds and validates paths", () => {
    expect(joinRelativeSegments([], "a.pdf")).toBe("a.pdf");
    expect(joinRelativeSegments(["notes", "2026"], "a.pdf")).toBe(
      "notes/2026/a.pdf",
    );
    expect(joinRelativeSegments([".."], "a.pdf")).toBeNull();
    expect(joinRelativeSegments(["notes"], "..")).toBeNull();
  });

  test("watchLedgerName flattens relativePath like desktop", () => {
    expect(
      watchLedgerName({ relativePath: "notes/2026/a.pdf", name: "a.pdf" }),
    ).toBe("notes__2026__a.pdf");
    expect(watchLedgerName({ relativePath: "a.pdf", name: "a.pdf" })).toBe(
      "a.pdf",
    );
  });

  test("SizeStabilizer requires consecutive stable sizes", () => {
    const s = new SizeStabilizer();
    const item = {
      name: "a.bin",
      uri: "content://a",
      size: 10,
      mtimeMs: 1,
      relativePath: "a.bin",
    };
    expect(s.observe(item)).toBe(STABLE_CHECKS <= 1);
    if (STABLE_CHECKS > 1) {
      expect(s.observe(item)).toBe(true);
    }
    expect(s.observe({ ...item, size: 11 })).toBe(STABLE_CHECKS <= 1);
  });
});
