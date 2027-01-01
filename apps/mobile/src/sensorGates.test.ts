import { describe, expect, test } from "bun:test";
import { cameraCaptureGateError, locationShareGateError } from "./sensorGates";

describe("sensor gates", () => {
  test("location fails closed when the toggle or permission is off", () => {
    expect(
      locationShareGateError({ enabled: false, permissionGranted: true }),
    ).toBe("location sharing disabled");
    expect(
      locationShareGateError({ enabled: true, permissionGranted: false }),
    ).toBe("location permission denied");
    expect(
      locationShareGateError({ enabled: true, permissionGranted: true }),
    ).toBeNull();
  });

  test("camera requires toggle, permission, and explicit consent", () => {
    expect(
      cameraCaptureGateError({
        enabled: false,
        permissionGranted: true,
        consent: "approved",
      }),
    ).toBe("camera capture disabled");
    expect(
      cameraCaptureGateError({
        enabled: true,
        permissionGranted: false,
        consent: "approved",
      }),
    ).toBe("camera permission denied");
    expect(
      cameraCaptureGateError({
        enabled: true,
        permissionGranted: true,
        consent: "declined",
      }),
    ).toBe("camera capture declined");
    expect(
      cameraCaptureGateError({
        enabled: true,
        permissionGranted: true,
        consent: "timeout",
      }),
    ).toBe("camera capture timed out");
    expect(
      cameraCaptureGateError({
        enabled: true,
        permissionGranted: true,
        consent: "approved",
      }),
    ).toBeNull();
  });
});
