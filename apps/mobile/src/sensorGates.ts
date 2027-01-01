/** Pure fail-closed gates for one-shot location and camera requests. */

export function locationShareGateError(opts: {
  enabled: boolean;
  permissionGranted: boolean;
}): string | null {
  if (!opts.enabled) return "location sharing disabled";
  if (!opts.permissionGranted) return "location permission denied";
  return null;
}

export function cameraCaptureGateError(opts: {
  enabled: boolean;
  permissionGranted: boolean;
  consent: "pending" | "approved" | "declined" | "timeout";
}): string | null {
  if (!opts.enabled) return "camera capture disabled";
  if (!opts.permissionGranted) return "camera permission denied";
  if (opts.consent === "declined") return "camera capture declined";
  if (opts.consent === "timeout") return "camera capture timed out";
  if (opts.consent !== "approved") return "camera capture waiting for consent";
  return null;
}
