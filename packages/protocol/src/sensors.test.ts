import { describe, expect, test } from "bun:test";
import {
  locationMapUrl,
  sanitizeCameraCapture,
  sanitizeCameraStatus,
  sanitizeLocationRequest,
  sanitizeLocationShare,
  sanitizeLocationStatus,
} from "./types";

describe("sensor payloads", () => {
  test("location request needs a non-empty id", () => {
    expect(sanitizeLocationRequest({ requestId: "  " })).toBeNull();
    expect(sanitizeLocationRequest({ requestId: "loc-1" })).toEqual({
      type: "location_request",
      requestId: "loc-1",
    });
  });

  test("location share rejects out-of-range coordinates", () => {
    expect(
      sanitizeLocationShare({
        requestId: "loc-1",
        lat: 91,
        lon: 0,
        timestampMs: 1,
      }),
    ).toBeNull();
    expect(
      sanitizeLocationShare({
        requestId: "loc-1",
        lat: 52.5,
        lon: 13.4,
        accuracyM: 12,
        timestampMs: 1_700_000_000_000,
      }),
    ).toMatchObject({
      type: "location_share",
      lat: 52.5,
      lon: 13.4,
      accuracyM: 12,
    });
  });

  test("location status is fail-closed without an error", () => {
    expect(sanitizeLocationStatus({ requestId: "loc-1" })).toBeNull();
    expect(
      sanitizeLocationStatus({
        requestId: "loc-1",
        error: "location sharing disabled",
      }),
    ).toEqual({
      type: "location_status",
      requestId: "loc-1",
      error: "location sharing disabled",
    });
  });

  test("camera status requires ok or an error", () => {
    expect(sanitizeCameraCapture({ requestId: "cam-1" })?.requestId).toBe(
      "cam-1",
    );
    expect(sanitizeCameraStatus({ requestId: "cam-1" })).toBeNull();
    expect(
      sanitizeCameraStatus({
        requestId: "cam-1",
        error: "camera capture declined",
      })?.error,
    ).toBe("camera capture declined");
    expect(
      sanitizeCameraStatus({
        requestId: "cam-1",
        ok: true,
        name: "cam-1.jpg",
      }),
    ).toMatchObject({ ok: true, name: "cam-1.jpg" });
  });

  test("map url is https and empty on bad coords", () => {
    expect(locationMapUrl(200, 0)).toBe("");
    const url = locationMapUrl(52.52, 13.405);
    expect(url.startsWith("https://www.openstreetmap.org/")).toBe(true);
    expect(url).toContain("52.52");
    expect(url).toContain("13.405");
  });
});
