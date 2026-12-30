import { describe, expect, test } from "bun:test";
import { bytesToHex } from "./hex";
import { sha256 } from "@noble/hashes/sha2.js";
import {
  ChunkAssembler,
  assertClipboardImageSize,
  chunkByteOffset,
  chunkCountForSize,
  clampResumeOffset,
  decodeChunkBitmap,
  encodeChunkBitmap,
  iterateFileChunks,
  missingChunkIndexes,
  planChunkedTransfer,
  toBase64,
} from "./transfer";
import { FILE_CHUNK_BYTES, MAX_CLIPBOARD_IMAGE_BYTES } from "./types";
import { fileAckBody, fileOfferBody } from "./frame";
import { generateDeviceKeys } from "./crypto";

describe("chunked transfer", () => {
  test("roundtrip plan + assemble", () => {
    const size = FILE_CHUNK_BYTES * 2 + 100;
    const bytes = new Uint8Array(size);
    for (let i = 0; i < size; i++) bytes[i] = i % 251;
    const plan = planChunkedTransfer(
      "t1",
      "a.bin",
      "application/octet-stream",
      bytes,
    );
    expect(plan.totalChunks).toBe(3);
    expect(plan.sha256).toBe(bytesToHex(sha256(bytes)));

    const asm = new ChunkAssembler(plan);
    plan.chunks.forEach((c, i) => asm.addChunk(i, c));
    expect(asm.isComplete()).toBe(true);
    const out = asm.finish(plan.sha256);
    expect(out).toEqual(bytes);
    expect(toBase64(out).length).toBeGreaterThan(0);
  });

  test("iterateFileChunks matches plan digest without chunks[]", () => {
    const size = FILE_CHUNK_BYTES * 2 + 50;
    const bytes = new Uint8Array(size);
    for (let i = 0; i < size; i++) bytes[i] = (i * 7) % 251;
    const plan = planChunkedTransfer(
      "t2",
      "b.bin",
      "application/octet-stream",
      bytes,
    );
    expect(chunkCountForSize(size)).toBe(plan.totalChunks);

    const asm = new ChunkAssembler({
      transferId: "t2",
      name: "b.bin",
      mimeType: "application/octet-stream",
      size,
      totalChunks: plan.totalChunks,
    });
    const iter = iterateFileChunks(bytes);
    let step = iter.next();
    while (!step.done) {
      asm.addChunk(step.value.index, step.value.dataBase64);
      step = iter.next();
    }
    expect(step.value).toBe(plan.sha256);
    expect(asm.finish(step.value)).toEqual(bytes);
  });

  test("clipboard purpose stores purpose and rejects oversize", () => {
    const bytes = new Uint8Array(100);
    const plan = planChunkedTransfer("c1", "clip.png", "image/png", bytes);
    const asm = new ChunkAssembler({
      ...plan,
      purpose: "clipboard",
      hash: plan.sha256,
    });
    expect(asm.purpose).toBe("clipboard");
    expect(asm.hash).toBe(plan.sha256);

    expect(() =>
      assertClipboardImageSize(MAX_CLIPBOARD_IMAGE_BYTES + 1),
    ).toThrow();
    expect(
      () =>
        new ChunkAssembler({
          transferId: "c2",
          name: "big.png",
          mimeType: "image/png",
          size: MAX_CLIPBOARD_IMAGE_BYTES + 1,
          totalChunks: 1,
          purpose: "clipboard",
        }),
    ).toThrow(/clipboard offer/);
  });

  test("bitmap + contiguous offset resume skips received chunks", () => {
    const size = FILE_CHUNK_BYTES * 3 + 20;
    const bytes = new Uint8Array(size);
    for (let i = 0; i < size; i++) bytes[i] = i % 199;
    const plan = planChunkedTransfer(
      "r1",
      "resume.bin",
      "application/octet-stream",
      bytes,
    );
    const asm = new ChunkAssembler(plan);
    asm.addChunk(0, plan.chunks[0]!);
    asm.addChunk(2, plan.chunks[2]!);
    expect(asm.nextMissingIndex()).toBe(1);
    expect(asm.nextContiguousOffset()).toBe(FILE_CHUNK_BYTES);
    expect(asm.hasChunk(0)).toBe(true);
    expect(asm.hasChunk(1)).toBe(false);
    const hex = asm.bitmapHex();
    const flags = decodeChunkBitmap(hex, plan.totalChunks);
    expect(flags).toEqual([true, false, true, false]);
    expect(missingChunkIndexes(flags ?? [])).toEqual([1, 3]);
    expect(encodeChunkBitmap([true, false, true, false])).toBe(hex);
    expect(chunkByteOffset(2)).toBe(FILE_CHUNK_BYTES * 2);
    expect(clampResumeOffset(FILE_CHUNK_BYTES, size)).toBe(FILE_CHUNK_BYTES);
    expect(clampResumeOffset(-4, size)).toBe(0);
    expect(
      asm.matchesOffer({
        name: "resume.bin",
        size,
        totalChunks: plan.totalChunks,
      }),
    ).toBe(true);
    expect(
      asm.matchesOffer({
        name: "other.bin",
        size,
        totalChunks: plan.totalChunks,
      }),
    ).toBe(false);
  });

  test("file_offer offset and file_ack roundtrip", () => {
    const keys = generateDeviceKeys();
    const offer = fileOfferBody(keys.deviceId, {
      transferId: "t-resume",
      name: "a.bin",
      mimeType: "application/octet-stream",
      size: FILE_CHUNK_BYTES * 2,
      totalChunks: 2,
      hash: "abc",
      offset: FILE_CHUNK_BYTES,
    });
    expect(offer.payload.type).toBe("file_offer");
    if (offer.payload.type === "file_offer") {
      expect(offer.payload.offset).toBe(FILE_CHUNK_BYTES);
      expect(offer.payload.hash).toBe("abc");
    }
    const ack = fileAckBody(keys.deviceId, {
      transferId: "t-resume",
      offset: FILE_CHUNK_BYTES,
      bitmap: encodeChunkBitmap([true, false]),
    });
    expect(ack?.payload.type).toBe("file_ack");
    if (ack?.payload.type === "file_ack") {
      expect(ack.payload.offset).toBe(FILE_CHUNK_BYTES);
      expect(decodeChunkBitmap(ack.payload.bitmap, 2)).toEqual([true, false]);
    }
    expect(
      fileAckBody(keys.deviceId, { transferId: "", offset: 0 }),
    ).toBeNull();
  });

  test("assembler keeps photo purpose and rejects oversized thumbs", () => {
    const asm = new ChunkAssembler({
      transferId: "p1",
      name: "9.jpg",
      mimeType: "image/jpeg",
      size: 12,
      totalChunks: 1,
      purpose: "photo_backup",
      relativePath: "2026/12/9.jpg",
    });
    expect(asm.purpose).toBe("photo_backup");
    expect(asm.relativePath).toBe("2026/12/9.jpg");
    expect(() => {
      new ChunkAssembler({
        transferId: "p2",
        name: "9.jpg",
        mimeType: "image/jpeg",
        size: 300_000,
        totalChunks: 5,
        purpose: "photo_thumb",
      });
    }).toThrow(/thumbnail/);
  });
});
