import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes } from "./hex";
import { normalizeRelativePath } from "./relativePath";
import {
  FILE_CHUNK_BYTES,
  MAX_CHUNKED_FILE_BYTES,
  MAX_CLIPBOARD_IMAGE_BYTES,
  MAX_FILE_ACK_BITMAP_CHARS,
  MAX_PHOTO_THUMB_BYTES,
  normalizeFileTransferPurpose,
  normalizeFolderSyncMode,
  sanitizeFolderSyncHash,
  type FileTransferPurpose,
  type FolderSyncMode,
} from "./types";

export type ChunkPlan = {
  transferId: string;
  name: string;
  mimeType: string;
  size: number;
  totalChunks: number;
  chunks: string[]; // base64
  sha256: string;
  purpose?: FileTransferPurpose;
};

export type ChunkedSendMeta = {
  transferId: string;
  name: string;
  mimeType: string;
  size: number;
  totalChunks: number;
  purpose?: FileTransferPurpose;
  hash?: string;
};

/**
 * Encode bytes to base64 without building one giant intermediate string
 * character-by-character (that OOMs Chromium/WebView on multi‑MB files).
 */
function toBase64(bytes: Uint8Array): string {
  const step = 0x8000;
  if (bytes.length <= step) {
    return btoa(String.fromCharCode(...bytes));
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i += step) {
    const slice = bytes.subarray(i, Math.min(i + step, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/** How many FILE_CHUNK_BYTES slices a payload needs (at least 1). */
export function chunkCountForSize(size: number): number {
  if (size <= 0) return 1;
  return Math.ceil(size / FILE_CHUNK_BYTES);
}

/** Byte offset of chunk `index` in the decoded file. */
export function chunkByteOffset(index: number): number {
  if (!Number.isFinite(index) || index <= 0) return 0;
  return Math.floor(index) * FILE_CHUNK_BYTES;
}

/** Clamp a resume offset onto `[0, size]`. Invalid values become 0. */
export function clampResumeOffset(offset: unknown, size: number): number {
  if (typeof offset !== "number" || !Number.isFinite(offset) || offset <= 0) {
    return 0;
  }
  const cap = Number.isFinite(size) && size > 0 ? size : 0;
  return Math.min(Math.floor(offset), cap);
}

/** Pack received-chunk flags into lowercase hex (bit i = chunk i). */
export function encodeChunkBitmap(received: readonly boolean[]): string {
  const bytes = new Uint8Array(Math.ceil(received.length / 8) || 1);
  for (let i = 0; i < received.length; i++) {
    if (received[i]) {
      const slot = i >> 3;
      bytes[slot] = (bytes[slot] ?? 0) | (1 << (i & 7));
    }
  }
  return bytesToHex(bytes);
}

/**
 * Decode a hex chunk bitmap. Returns null when the hex is unusable or
 * longer than {@link MAX_FILE_ACK_BITMAP_CHARS}.
 */
export function decodeChunkBitmap(
  hex: unknown,
  totalChunks: number,
): boolean[] | null {
  if (typeof hex !== "string") return null;
  const clean = hex.trim().toLowerCase();
  if (!clean || clean.length > MAX_FILE_ACK_BITMAP_CHARS) return null;
  if (clean.length % 2 !== 0 || !/^[0-9a-f]+$/.test(clean)) return null;
  const count = Math.max(1, Math.floor(totalChunks) || 1);
  try {
    const bytes = hexToBytes(clean);
    const flags = Array.from({ length: count }, () => false);
    for (let i = 0; i < count; i++) {
      const byte = bytes[i >> 3];
      if (byte == null) break;
      flags[i] = (byte & (1 << (i & 7))) !== 0;
    }
    return flags;
  } catch {
    return null;
  }
}

/** Indexes the sender still needs to transmit. */
export function missingChunkIndexes(received: readonly boolean[]): number[] {
  const missing: number[] = [];
  for (let i = 0; i < received.length; i++) {
    if (!received[i]) missing.push(i);
  }
  return missing;
}

/** Delay before the next relay chunk so average rate stays near `bytesPerSec`. */
export function relayChunkDelayMs(
  chunkDecodedBytes: number,
  bytesPerSec: number,
): number {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return 0;
  const n = Math.max(1, Math.floor(chunkDecodedBytes) || 1);
  return Math.ceil((n / bytesPerSec) * 1000);
}

export function assertSendableSize(size: number): void {
  if (size > MAX_CHUNKED_FILE_BYTES) {
    throw new Error(`file too large (${size} > ${MAX_CHUNKED_FILE_BYTES})`);
  }
}

export function assertClipboardImageSize(size: number): void {
  if (size > MAX_CLIPBOARD_IMAGE_BYTES) {
    throw new Error(
      `clipboard image too large (${size} > ${MAX_CLIPBOARD_IMAGE_BYTES})`,
    );
  }
}

export function assertPhotoThumbSize(size: number): void {
  if (size > MAX_PHOTO_THUMB_BYTES) {
    throw new Error(
      `photo thumbnail too large (${size} > ${MAX_PHOTO_THUMB_BYTES})`,
    );
  }
}

export function assertPurposeSize(
  purpose: FileTransferPurpose,
  size: number,
): void {
  if (purpose === "clipboard") {
    assertClipboardImageSize(size);
    return;
  }
  if (purpose === "photo_thumb") {
    assertPhotoThumbSize(size);
    return;
  }
  assertSendableSize(size);
}

/**
 * Stream chunk base64 payloads one slice at a time (no full-file base64,
 * no chunks[] array). Caller sends offer → each chunk → done with digest.
 */
export function* iterateFileChunks(
  bytes: Uint8Array,
): Generator<{ index: number; dataBase64: string }, string, void> {
  assertSendableSize(bytes.byteLength);
  const hasher = sha256.create();
  const total = chunkCountForSize(bytes.byteLength);
  if (bytes.byteLength === 0) {
    yield { index: 0, dataBase64: "" };
    return bytesToHex(hasher.digest());
  }
  for (let index = 0; index < total; index++) {
    const offset = index * FILE_CHUNK_BYTES;
    const slice = bytes.subarray(
      offset,
      Math.min(offset + FILE_CHUNK_BYTES, bytes.byteLength),
    );
    hasher.update(slice);
    yield { index, dataBase64: toBase64(slice) };
  }
  return bytesToHex(hasher.digest());
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/** Plan a chunked send from raw bytes. Throws if over soft cap. */
export function planChunkedTransfer(
  transferId: string,
  name: string,
  mimeType: string,
  bytes: Uint8Array,
): ChunkPlan {
  if (bytes.byteLength > MAX_CHUNKED_FILE_BYTES) {
    throw new Error(
      `file too large (${bytes.byteLength} > ${MAX_CHUNKED_FILE_BYTES})`,
    );
  }
  const chunks: string[] = [];
  for (let offset = 0; offset < bytes.byteLength; offset += FILE_CHUNK_BYTES) {
    const slice = bytes.subarray(
      offset,
      Math.min(offset + FILE_CHUNK_BYTES, bytes.byteLength),
    );
    chunks.push(toBase64(slice));
  }
  return {
    transferId,
    name,
    mimeType,
    size: bytes.byteLength,
    totalChunks: chunks.length || 1,
    chunks: chunks.length ? chunks : [""],
    sha256: bytesToHex(sha256(bytes)),
  };
}

export function planChunkedTransferFromBase64(
  transferId: string,
  name: string,
  mimeType: string,
  dataBase64: string,
): ChunkPlan {
  return planChunkedTransfer(
    transferId,
    name,
    mimeType,
    fromBase64(dataBase64),
  );
}

export class ChunkAssembler {
  readonly transferId: string;
  readonly name: string;
  readonly mimeType: string;
  readonly size: number;
  readonly totalChunks: number;
  readonly purpose: FileTransferPurpose;
  readonly hash?: string;
  /** Optional relative path under the receiver save folder. */
  readonly relativePath?: string;
  /** Folder-sync two-way declaration from the offer (undefined = legacy). */
  readonly folderSyncMode?: FolderSyncMode;
  /** Folder-sync two-way baseline hash from the offer, when usable. */
  readonly syncBaseHash?: string;
  /** Folder-sync two-way sender mtime (epoch ms) from the offer. */
  readonly mtimeMs?: number;
  private parts: (Uint8Array | null)[];
  private received = 0;

  constructor(offer: {
    transferId: string;
    name: string;
    mimeType: string;
    size: number;
    totalChunks: number;
    purpose?: FileTransferPurpose;
    hash?: string;
    relativePath?: string;
    folderSyncMode?: FolderSyncMode;
    syncBaseHash?: string;
    mtimeMs?: number;
  }) {
    const purpose = normalizeFileTransferPurpose(offer.purpose);
    if (purpose === "clipboard") {
      if (offer.size > MAX_CLIPBOARD_IMAGE_BYTES) {
        throw new Error("clipboard offer exceeds size cap");
      }
    } else if (purpose === "photo_thumb") {
      if (offer.size > MAX_PHOTO_THUMB_BYTES) {
        throw new Error("photo thumbnail offer exceeds size cap");
      }
    } else if (offer.size > MAX_CHUNKED_FILE_BYTES) {
      throw new Error("offer exceeds size cap");
    }
    this.transferId = offer.transferId;
    this.name = offer.name;
    this.mimeType = offer.mimeType;
    this.size = offer.size;
    this.totalChunks = offer.totalChunks;
    this.purpose = purpose;
    this.hash = offer.hash;
    this.folderSyncMode = normalizeFolderSyncMode(offer.folderSyncMode);
    this.syncBaseHash = sanitizeFolderSyncHash(offer.syncBaseHash);
    this.mtimeMs =
      typeof offer.mtimeMs === "number" &&
      Number.isFinite(offer.mtimeMs) &&
      offer.mtimeMs >= 0
        ? Math.floor(offer.mtimeMs)
        : undefined;
    this.relativePath = normalizeRelativePath(offer.relativePath);
    this.parts = Array.from({ length: offer.totalChunks }, () => null);
  }

  addChunk(index: number, dataBase64: string): void {
    if (index < 0 || index >= this.totalChunks) {
      throw new Error("chunk index out of range");
    }
    if (this.parts[index] !== null) return;
    this.parts[index] = fromBase64(dataBase64);
    this.received += 1;
  }

  hasChunk(index: number): boolean {
    return index >= 0 && index < this.totalChunks && this.parts[index] !== null;
  }

  receivedFlags(): boolean[] {
    return this.parts.map((part) => part !== null);
  }

  bitmapHex(): string {
    return encodeChunkBitmap(this.receivedFlags());
  }

  /** First missing chunk index, or `totalChunks` when complete. */
  nextMissingIndex(): number {
    for (let i = 0; i < this.parts.length; i++) {
      if (this.parts[i] === null) return i;
    }
    return this.totalChunks;
  }

  /** Resume token: byte offset of the first missing contiguous chunk. */
  nextContiguousOffset(): number {
    const index = this.nextMissingIndex();
    if (index >= this.totalChunks) return this.size;
    return Math.min(chunkByteOffset(index), this.size);
  }

  /** True when a re-offer describes the same in-flight file. */
  matchesOffer(offer: {
    name: string;
    size: number;
    totalChunks: number;
    mimeType?: string;
    hash?: string;
    purpose?: FileTransferPurpose;
    relativePath?: string;
    folderSyncMode?: FolderSyncMode;
    syncBaseHash?: string;
  }): boolean {
    if (offer.size !== this.size || offer.totalChunks !== this.totalChunks) {
      return false;
    }
    if (offer.name !== this.name) return false;
    const purpose = normalizeFileTransferPurpose(offer.purpose);
    if (purpose !== this.purpose) return false;
    if (this.hash && offer.hash && this.hash !== offer.hash) return false;
    const relativePath = normalizeRelativePath(offer.relativePath);
    if ((this.relativePath ?? "") !== (relativePath ?? "")) return false;
    if (
      normalizeFolderSyncMode(offer.folderSyncMode) !==
      (this.folderSyncMode ?? undefined)
    ) {
      return false;
    }
    if (
      (sanitizeFolderSyncHash(offer.syncBaseHash) ?? "") !==
      (this.syncBaseHash ?? "")
    ) {
      return false;
    }
    return true;
  }

  get progress(): number {
    return this.totalChunks === 0 ? 1 : this.received / this.totalChunks;
  }

  isComplete(): boolean {
    return this.received >= this.totalChunks;
  }

  finish(expectedSha256: string): Uint8Array {
    if (!this.isComplete()) {
      throw new Error("missing chunks");
    }
    const total = this.parts.reduce((n, p) => n + (p?.byteLength ?? 0), 0);
    const out = new Uint8Array(total);
    let offset = 0;
    for (const part of this.parts) {
      if (!part) throw new Error("missing chunk");
      out.set(part, offset);
      offset += part.byteLength;
    }
    const digest = bytesToHex(sha256(out));
    if (digest !== expectedSha256) {
      throw new Error("sha256 mismatch");
    }
    return out;
  }

  finishBase64(expectedSha256: string): string {
    return toBase64(this.finish(expectedSha256));
  }
}

export { toBase64, fromBase64 };
