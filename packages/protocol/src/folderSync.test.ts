import { describe, expect, test } from "bun:test";
import {
  classifyFolderSyncReceive,
  conflictCopyRelativePath,
  folderSyncRefsEqual,
  isFolderSyncConflictCopyName,
  isFolderSyncTwoWayActive,
  planFolderSyncReceive,
  resolveFolderSyncMode,
  type FolderSyncFileRef,
} from "./folderSync";
import { fileOfferBody, fileTransferBody, folderSyncStatusBody } from "./frame";
import { ChunkAssembler, planChunkedTransfer } from "./transfer";
import {
  FOLDER_SYNC_STATUS_MAX_AGE_MS,
  isFreshFolderSyncStatus,
  normalizeFolderSyncMode,
  sanitizeFolderSyncHash,
  sanitizeFolderSyncStatus,
} from "./types";

const HASH_A = "a".repeat(64);
const HASH_B = "b".repeat(64);
const HASH_C = "c".repeat(64);

const ref = (
  size: number,
  mtimeMs: number,
  hash?: string,
): FolderSyncFileRef => ({ size, mtimeMs, hash });

const BASE = ref(10, 100, HASH_A);
const LOCAL_CHANGED = ref(11, 200, HASH_B);
const REMOTE_CHANGED = ref(12, 300, HASH_C);

describe("resolveFolderSyncMode consent", () => {
  test("two-way only when watch + local opt-in + peer opt-in all on", () => {
    expect(
      resolveFolderSyncMode({
        localEnabled: true,
        localTwoWayEnabled: true,
        peerTwoWayEnabled: true,
      }),
    ).toBe("two-way");
    expect(
      isFolderSyncTwoWayActive({
        localEnabled: true,
        localTwoWayEnabled: true,
        peerTwoWayEnabled: true,
      }),
    ).toBe(true);
  });

  test("either side missing opt-in stays legacy one-way", () => {
    for (const consent of [
      {
        localEnabled: true,
        localTwoWayEnabled: true,
        peerTwoWayEnabled: false,
      },
      {
        localEnabled: true,
        localTwoWayEnabled: false,
        peerTwoWayEnabled: true,
      },
      {
        localEnabled: true,
        localTwoWayEnabled: false,
        peerTwoWayEnabled: false,
      },
    ]) {
      expect(resolveFolderSyncMode(consent)).toBe("one-way");
      expect(isFolderSyncTwoWayActive(consent)).toBe(false);
    }
  });

  test("watch off resolves to off even with both opt-ins on", () => {
    expect(
      resolveFolderSyncMode({
        localEnabled: false,
        localTwoWayEnabled: true,
        peerTwoWayEnabled: true,
      }),
    ).toBe("off");
  });

  test("normalizeFolderSyncMode keeps unknown/omitted legacy", () => {
    expect(normalizeFolderSyncMode("two-way")).toBe("two-way");
    expect(normalizeFolderSyncMode("one-way")).toBe("one-way");
    expect(normalizeFolderSyncMode(undefined)).toBeUndefined();
    expect(normalizeFolderSyncMode("sideways")).toBeUndefined();
    expect(normalizeFolderSyncMode(2)).toBeUndefined();
  });
});

describe("folderSyncRefsEqual", () => {
  test("hash wins over size/mtime when both sides know it", () => {
    expect(folderSyncRefsEqual(ref(1, 1, HASH_A), ref(999, 999, HASH_A))).toBe(
      true,
    );
    expect(
      folderSyncRefsEqual(ref(10, 100, HASH_A), ref(10, 100, HASH_B)),
    ).toBe(false);
  });

  test("falls back to size+mtime for legacy ledger entries without hash", () => {
    expect(folderSyncRefsEqual(ref(10, 100), ref(10, 100, HASH_A))).toBe(true);
    expect(folderSyncRefsEqual(ref(10, 100), ref(10, 101))).toBe(false);
    expect(folderSyncRefsEqual(ref(10, 100), ref(11, 100))).toBe(false);
  });

  test("sanitizeFolderSyncHash lowercases and rejects junk", () => {
    expect(sanitizeFolderSyncHash("A".repeat(64))).toBe(HASH_A);
    expect(sanitizeFolderSyncHash("xyz")).toBeUndefined();
    expect(sanitizeFolderSyncHash(undefined)).toBeUndefined();
  });
});

describe("classifyFolderSyncReceive two-way", () => {
  const decide = (
    over: Partial<Parameters<typeof classifyFolderSyncReceive>[0]>,
  ) =>
    classifyFolderSyncReceive({
      mode: "two-way",
      baseline: BASE,
      local: BASE,
      incoming: REMOTE_CHANGED,
      ...over,
    }).kind;

  test("only remote changed -> accept (fast-forward)", () => {
    expect(decide({})).toBe("accept-incoming");
  });

  test("only local changed -> keep-local", () => {
    expect(decide({ local: LOCAL_CHANGED, incoming: BASE })).toBe("keep-local");
  });

  test("both sides changed -> conflict", () => {
    expect(decide({ local: LOCAL_CHANGED })).toBe("conflict");
  });

  test("identical local and incoming -> already-in-sync", () => {
    expect(decide({ local: REMOTE_CHANGED })).toBe("already-in-sync");
  });

  test("no local file -> accept incoming", () => {
    expect(decide({ local: null })).toBe("accept-incoming");
  });

  test("no baseline but both exist and differ -> conflict (no silent loss)", () => {
    expect(decide({ baseline: null, local: LOCAL_CHANGED })).toBe("conflict");
  });

  test("no baseline and identical -> already-in-sync, not conflict", () => {
    expect(decide({ baseline: null, local: REMOTE_CHANGED })).toBe(
      "already-in-sync",
    );
  });

  test("legacy refs without hashes still classify by size+mtime", () => {
    expect(
      classifyFolderSyncReceive({
        mode: "two-way",
        baseline: ref(10, 100),
        local: ref(10, 100),
        incoming: ref(20, 200),
      }).kind,
    ).toBe("accept-incoming");
    expect(
      classifyFolderSyncReceive({
        mode: "two-way",
        baseline: ref(10, 100),
        local: ref(11, 111),
        incoming: ref(12, 222),
      }).kind,
    ).toBe("conflict");
  });
});

describe("classifyFolderSyncReceive backward compatibility", () => {
  test("one-way and off keep legacy accept-overwrite (even both-changed shape)", () => {
    for (const mode of ["one-way", "off"] as const) {
      expect(
        classifyFolderSyncReceive({
          mode,
          baseline: BASE,
          local: LOCAL_CHANGED,
          incoming: REMOTE_CHANGED,
        }).kind,
      ).toBe("accept-incoming");
    }
  });

  test("deletions are never propagated in any mode (v1)", () => {
    for (const mode of ["two-way", "one-way", "off"] as const) {
      expect(
        classifyFolderSyncReceive({
          mode,
          baseline: BASE,
          local: BASE,
          incoming: null,
        }).kind,
      ).toBe("ignore-delete");
      expect(
        classifyFolderSyncReceive({
          mode,
          baseline: null,
          local: LOCAL_CHANGED,
          incoming: null,
        }).kind,
      ).toBe("ignore-delete");
    }
  });
});

describe("conflictCopyRelativePath", () => {
  const ts = Date.UTC(2026, 11, 31, 10, 16, 0, 0);

  test("inserts marker before extension, keeps directory", () => {
    expect(conflictCopyRelativePath("notes/a.pdf", { ts, hash: HASH_B })).toBe(
      "notes/a.conflict-20261231T101600000-bbbbbbbb.pdf",
    );
  });

  test("no-extension and multi-dot names", () => {
    expect(conflictCopyRelativePath("README", { ts, hash: HASH_B })).toBe(
      "README.conflict-20261231T101600000-bbbbbbbb",
    );
    expect(
      conflictCopyRelativePath("archive.tar.gz", { ts, hash: HASH_C }),
    ).toBe("archive.tar.conflict-20261231T101600000-cccccccc.gz");
  });

  test("unique per timestamp and per hash", () => {
    const a = conflictCopyRelativePath("a.txt", { ts, hash: HASH_B });
    const b = conflictCopyRelativePath("a.txt", {
      ts: ts + 1000,
      hash: HASH_B,
    });
    const c = conflictCopyRelativePath("a.txt", { ts, hash: HASH_C });
    expect(new Set([a, b, c]).size).toBe(3);
  });

  test("falls back to incoming tag without a usable hash", () => {
    expect(conflictCopyRelativePath("a.txt", {})).toContain(
      ".conflict-unknown-time-incoming.txt",
    );
  });

  test("long stems stay within the 200-char segment cap", () => {
    const long = `${"x".repeat(190)}.pdf`;
    const out = conflictCopyRelativePath(long, { ts, hash: HASH_B });
    const base = out.split("/").pop() ?? "";
    expect(base.length).toBeLessThanOrEqual(200);
    expect(base.endsWith(".pdf")).toBe(true);
    expect(isFolderSyncConflictCopyName(base)).toBe(true);
  });

  test("conflict copies are recognisable by name (watcher ignore)", () => {
    expect(isFolderSyncConflictCopyName("a.conflict-2026-x.pdf")).toBe(true);
    expect(isFolderSyncConflictCopyName("A.CONFLICT-X.PDF")).toBe(true);
    expect(isFolderSyncConflictCopyName("a.pdf")).toBe(false);
    expect(isFolderSyncConflictCopyName("conflicted.pdf")).toBe(false);
  });
});

describe("planFolderSyncReceive", () => {
  const ts = Date.UTC(2026, 11, 31, 10, 16, 0, 0);

  test("conflict saves incoming under the conflict path, original untouched", () => {
    const plan = planFolderSyncReceive({
      mode: "two-way",
      baseline: BASE,
      local: LOCAL_CHANGED,
      incoming: REMOTE_CHANGED,
      relativePath: "notes/a.pdf",
      ts,
    });
    expect(plan.kind).toBe("conflict");
    expect(plan.saveRelativePath).toBe(
      "notes/a.conflict-20261231T101600000-cccccccc.pdf",
    );
    expect(plan.saveRelativePath).not.toBe("notes/a.pdf");
  });

  test("non-conflict plans save at the original path", () => {
    const plan = planFolderSyncReceive({
      mode: "two-way",
      baseline: BASE,
      local: BASE,
      incoming: REMOTE_CHANGED,
      relativePath: "notes/a.pdf",
      ts,
    });
    expect(plan).toEqual({
      kind: "accept-incoming",
      saveRelativePath: "notes/a.pdf",
    });
  });

  test("deletion plan keeps original path and ignore-delete kind", () => {
    const plan = planFolderSyncReceive({
      mode: "two-way",
      baseline: BASE,
      local: BASE,
      incoming: null,
      relativePath: "notes/a.pdf",
      ts,
    });
    expect(plan.kind).toBe("ignore-delete");
    expect(plan.saveRelativePath).toBe("notes/a.pdf");
  });
});

describe("folder_sync_status payload", () => {
  test("sanitize keeps booleans, defaults twoWay off, rejects junk ts", () => {
    expect(
      sanitizeFolderSyncStatus({ enabled: true, twoWayEnabled: true, ts: 5 }),
    ).toEqual({
      type: "folder_sync_status",
      enabled: true,
      twoWayEnabled: true,
      ts: 5,
    });
    expect(
      sanitizeFolderSyncStatus({ enabled: false, ts: 5 })?.twoWayEnabled,
    ).toBe(false);
    expect(sanitizeFolderSyncStatus({ enabled: true, ts: "now" })).toBeNull();
    expect(sanitizeFolderSyncStatus({ enabled: "yes", ts: 5 })).toBeNull();
  });

  test("freshness window drops stale peer consent", () => {
    const now = 1_000_000;
    expect(isFreshFolderSyncStatus(now, now)).toBe(true);
    expect(
      isFreshFolderSyncStatus(now - FOLDER_SYNC_STATUS_MAX_AGE_MS - 1, now),
    ).toBe(false);
    expect(isFreshFolderSyncStatus(Number.NaN, now)).toBe(false);
  });

  test("body builder returns null for invalid input", () => {
    expect(
      folderSyncStatusBody("dev", { enabled: true, ts: 1 }),
    ).not.toBeNull();
    expect(folderSyncStatusBody("dev", { enabled: true })).toBeNull();
    expect(
      folderSyncStatusBody("dev", { enabled: true, twoWayEnabled: true, ts: 1 })
        ?.payload,
    ).toEqual({
      type: "folder_sync_status",
      enabled: true,
      twoWayEnabled: true,
      ts: 1,
    });
  });
});

describe("wire fields: two-way declarations and resume", () => {
  const offer = {
    transferId: "t1",
    name: "a.pdf",
    mimeType: "application/pdf",
    size: 2048,
    totalChunks: 1,
    hash: HASH_B,
    relativePath: "notes/a.pdf",
    folderSyncMode: "two-way" as const,
    syncBaseHash: HASH_A,
    mtimeMs: 123_456.9,
  };

  test("file_offer carries two-way fields only when declared two-way", () => {
    const body = fileOfferBody("dev-a", offer, "dev-b");
    expect(body.payload).toMatchObject({
      type: "file_offer",
      folderSyncMode: "two-way",
      syncBaseHash: HASH_A,
      mtimeMs: 123_456,
    });
    const legacy = fileOfferBody("dev-a", {
      ...offer,
      folderSyncMode: "one-way",
    });
    expect(legacy.payload).not.toHaveProperty("folderSyncMode");
    expect(legacy.payload).not.toHaveProperty("syncBaseHash");
    expect(legacy.payload).not.toHaveProperty("mtimeMs");
  });

  test("file_transfer carries two-way fields only when declared two-way", () => {
    const body = fileTransferBody("dev-a", {
      name: "a.pdf",
      mimeType: "application/pdf",
      dataBase64: "AA==",
      size: 1,
      hash: HASH_B,
      ...offer,
    });
    expect(body.payload).toMatchObject({
      folderSyncMode: "two-way",
      syncBaseHash: HASH_A,
    });
    const legacy = fileTransferBody("dev-a", {
      name: "a.pdf",
      mimeType: "application/pdf",
      dataBase64: "AA==",
      size: 1,
    });
    expect(legacy.payload).not.toHaveProperty("folderSyncMode");
  });

  test("assembler stores fields and resume re-offer still matches", () => {
    const asm = new ChunkAssembler(offer);
    expect(asm.folderSyncMode).toBe("two-way");
    expect(asm.syncBaseHash).toBe(HASH_A);
    expect(asm.mtimeMs).toBe(123_456);
    // Same transfer re-offered (resume path) must match.
    expect(asm.matchesOffer(offer)).toBe(true);
    // A materially different re-offer must not hijack the in-flight receive.
    expect(asm.matchesOffer({ ...offer, folderSyncMode: "one-way" })).toBe(
      false,
    );
    expect(asm.matchesOffer({ ...offer, syncBaseHash: HASH_C })).toBe(false);
    expect(asm.matchesOffer({ ...offer, relativePath: "other/a.pdf" })).toBe(
      false,
    );
  });

  test("legacy offer without fields assembles and matches an identical re-offer", () => {
    const bytes = new TextEncoder().encode("hello resume");
    const plan = planChunkedTransfer("t9", "a.txt", "text/plain", bytes);
    const asm = new ChunkAssembler(plan);
    expect(asm.folderSyncMode).toBeUndefined();
    expect(asm.matchesOffer(plan)).toBe(true);
    plan.chunks.forEach((c, i) => asm.addChunk(i, c));
    expect(asm.finish(plan.sha256)).toEqual(bytes);
  });
});
