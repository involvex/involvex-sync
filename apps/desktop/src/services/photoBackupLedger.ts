const KEY = "invx.photoBackupLedger";

export type PhotoBackupLedger = Record<
  string,
  { size: number; takenAt: number }
>;

export function photoLedgerKey(
  photoId: string,
  size: number,
  takenAt: number,
): string {
  return `${photoId}|${size}|${takenAt}`;
}

export function loadPhotoBackupLedger(): PhotoBackupLedger {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as PhotoBackupLedger;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function savePhotoBackupLedger(ledger: PhotoBackupLedger): void {
  localStorage.setItem(KEY, JSON.stringify(ledger));
}

export function isPhotoBackedUp(
  ledger: PhotoBackupLedger,
  photoId: string,
  size: number,
  takenAt: number,
): boolean {
  const hit = ledger[photoLedgerKey(photoId, size, takenAt)];
  return Boolean(hit && hit.size === size && hit.takenAt === takenAt);
}

export function markPhotoBackedUp(
  ledger: PhotoBackupLedger,
  photoId: string,
  size: number,
  takenAt: number,
): PhotoBackupLedger {
  const next = {
    ...ledger,
    [photoLedgerKey(photoId, size, takenAt)]: { size, takenAt },
  };
  const keys = Object.keys(next);
  if (keys.length > 2000) {
    for (const key of keys.slice(0, keys.length - 2000)) {
      delete next[key];
    }
  }
  savePhotoBackupLedger(next);
  return next;
}
