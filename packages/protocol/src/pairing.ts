import { sha256 } from "@noble/hashes/sha2.js";
import { fingerprint } from "./crypto";
import type { DeviceIdentity, DeviceKeys, DeviceType } from "./types";
import { PROTOCOL_VERSION } from "./types";

const utf8 = new TextEncoder();

export type PairingPayload = {
  v: typeof PROTOCOL_VERSION;
  kind: "involvex-sync-pair";
  device: DeviceIdentity;
  /** Optional LAN hint after pairing */
  host?: string;
  port?: number;
};

/** Plaintext LAN pair request (before encrypted frames). */
export type PairRequestPayload = {
  v: typeof PROTOCOL_VERSION;
  kind: "involvex-sync-pair-request";
  device: DeviceIdentity;
};

export type PairAcceptPayload = {
  v: typeof PROTOCOL_VERSION;
  kind: "involvex-sync-pair-accept";
  device: DeviceIdentity;
  host?: string;
  port?: number;
};

export type PairRejectPayload = {
  v: typeof PROTOCOL_VERSION;
  kind: "involvex-sync-pair-reject";
  deviceId: string;
  reason?: string;
};

/** Phone → desktop after both users confirm the shared SAS. */
export type PairConfirmPayload = {
  v: typeof PROTOCOL_VERSION;
  kind: "involvex-sync-pair-confirm";
  deviceId: string;
};

export type PairHandshake =
  | PairRequestPayload
  | PairAcceptPayload
  | PairRejectPayload
  | PairConfirmPayload;

export function buildPairingPayload(
  keys: DeviceKeys,
  name: string,
  type: DeviceType,
  host?: string,
  port?: number,
): PairingPayload {
  return {
    v: PROTOCOL_VERSION,
    kind: "involvex-sync-pair",
    device: {
      deviceId: keys.deviceId,
      name,
      type,
      ed25519PublicKey: keys.ed25519.publicKey,
      x25519PublicKey: keys.x25519.publicKey,
    },
    host,
    port,
  };
}

export function buildPairRequest(
  keys: DeviceKeys,
  name: string,
  type: DeviceType,
): PairRequestPayload {
  return {
    v: PROTOCOL_VERSION,
    kind: "involvex-sync-pair-request",
    device: {
      deviceId: keys.deviceId,
      name,
      type,
      ed25519PublicKey: keys.ed25519.publicKey,
      x25519PublicKey: keys.x25519.publicKey,
    },
  };
}

export function buildPairAccept(
  keys: DeviceKeys,
  name: string,
  type: DeviceType,
  host?: string,
  port?: number,
): PairAcceptPayload {
  return {
    v: PROTOCOL_VERSION,
    kind: "involvex-sync-pair-accept",
    device: {
      deviceId: keys.deviceId,
      name,
      type,
      ed25519PublicKey: keys.ed25519.publicKey,
      x25519PublicKey: keys.x25519.publicKey,
    },
    host,
    port,
  };
}

export function buildPairReject(
  deviceId: string,
  reason?: string,
): PairRejectPayload {
  return {
    v: PROTOCOL_VERSION,
    kind: "involvex-sync-pair-reject",
    deviceId,
    reason,
  };
}

export function buildPairConfirm(deviceId: string): PairConfirmPayload {
  return {
    v: PROTOCOL_VERSION,
    kind: "involvex-sync-pair-confirm",
    deviceId,
  };
}

/**
 * Short authentication string for live LAN pairing.
 * Order-independent over both Ed25519 public keys so a MITM key swap
 * changes the code both screens show.
 */
export function pairingSas(
  ed25519PublicKeyA: string,
  ed25519PublicKeyB: string,
): string {
  const a = ed25519PublicKeyA.toLowerCase();
  const b = ed25519PublicKeyB.toLowerCase();
  const [lo, hi] = a < b ? [a, b] : [b, a];
  const digest = sha256(utf8.encode(`${lo}|${hi}`));
  // First 4 bytes as big-endian uint32 → 6 decimal digits.
  const n =
    ((digest[0]! << 24) |
      (digest[1]! << 16) |
      (digest[2]! << 8) |
      digest[3]!) >>>
    0;
  return String(n % 1_000_000).padStart(6, "0");
}

export function pairingQrText(payload: PairingPayload): string {
  return JSON.stringify(payload);
}

function isDeviceIdentity(d: unknown): d is DeviceIdentity {
  if (!d || typeof d !== "object") return false;
  const o = d as DeviceIdentity;
  return (
    typeof o.deviceId === "string" &&
    typeof o.name === "string" &&
    typeof o.ed25519PublicKey === "string" &&
    typeof o.x25519PublicKey === "string"
  );
}

export function parsePairingQr(text: string): PairingPayload | null {
  try {
    const parsed = JSON.parse(text) as PairingPayload;
    if (parsed.kind !== "involvex-sync-pair") return null;
    if (parsed.v !== PROTOCOL_VERSION) return null;
    if (!isDeviceIdentity(parsed.device)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parsePairHandshake(raw: string): PairHandshake | null {
  try {
    const parsed = JSON.parse(raw) as PairHandshake;
    if (parsed.v !== PROTOCOL_VERSION) return null;
    switch (parsed.kind) {
      case "involvex-sync-pair-request":
        if (!isDeviceIdentity(parsed.device)) return null;
        return parsed;
      case "involvex-sync-pair-accept":
        if (!isDeviceIdentity(parsed.device)) return null;
        return parsed;
      case "involvex-sync-pair-reject":
        if (typeof parsed.deviceId !== "string") return null;
        return parsed;
      case "involvex-sync-pair-confirm":
        if (typeof parsed.deviceId !== "string") return null;
        return parsed;
      default: {
        const _exhaustive: never = parsed;
        void _exhaustive;
        return null;
      }
    }
  } catch {
    return null;
  }
}

export function deviceFingerprint(device: DeviceIdentity): string {
  return fingerprint(device.ed25519PublicKey);
}
