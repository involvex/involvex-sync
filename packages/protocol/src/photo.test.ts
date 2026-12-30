import { describe, expect, test } from "bun:test";
import { photoBackupRelativePath, sanitizePhotoId } from "./types";

describe("photo helpers", () => {
  test("backup path uses year/month and strips separators", () => {
    const taken = new Date(2026, 11, 4, 15, 0, 0).getTime();
    expect(photoBackupRelativePath(taken, "IMG/1.jpg")).toBe(
      "2026/12/IMG_1.jpg",
    );
    expect(photoBackupRelativePath(0, "../x.jpg")).toBe(
      "unknown/unknown/_x.jpg",
    );
    expect(photoBackupRelativePath(taken, "")).toBe("2026/12/photo.jpg");
  });

  test("photo ids are digits only", () => {
    expect(sanitizePhotoId("42")).toBe("42");
    expect(sanitizePhotoId("42a")).toBe("");
  });
});
