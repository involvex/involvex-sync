/** Local-only peer display fields. Never used for routing or pairing. */

export const PEER_COLOR_IDS = [
  "forest",
  "amber",
  "slate",
  "rose",
  "sky",
  "violet",
] as const;

export type PeerColorId = (typeof PEER_COLOR_IDS)[number];

export const PEER_LABEL_MAX = 40;

export function parsePeerColor(value: unknown): PeerColorId | undefined {
  if (
    typeof value === "string" &&
    (PEER_COLOR_IDS as readonly string[]).includes(value)
  ) {
    return value as PeerColorId;
  }
  return undefined;
}

export function sanitizePeerLabel(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim().slice(0, PEER_LABEL_MAX);
  return trimmed || undefined;
}

/** Nickname when set, otherwise the pairing name. */
export function peerDisplayName(peer: {
  name: string;
  label?: string;
}): string {
  return sanitizePeerLabel(peer.label) ?? peer.name;
}
