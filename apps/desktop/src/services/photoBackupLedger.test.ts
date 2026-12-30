import { beforeAll, describe, expect, test } from "bun:test";
import {
  isPhotoBackedUp,
  markPhotoBackedUp,
  photoLedgerKey,
} from "./photoBackupLedger";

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

describe("photoBackupLedger", () => {
  test("marks a photo and misses a changed size", () => {
    const ledger = markPhotoBackedUp({}, "9", 100, 50);
    expect(isPhotoBackedUp(ledger, "9", 100, 50)).toBe(true);
    expect(isPhotoBackedUp(ledger, "9", 101, 50)).toBe(false);
    expect(photoLedgerKey("9", 100, 50)).toBe("9|100|50");
  });
});
