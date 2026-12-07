import { describe, expect, test } from "bun:test";
import {
  adbScreencapRequestBody,
  decryptFrame,
  encryptFrame,
  generateDeviceKeys,
  remoteCommandBody,
  remoteCommandResultBody,
  screenStreamBody,
  serializeFrame,
  parseFrame,
} from "./index";

describe("remote_command", () => {
  test("roundtrip pwsh command + result", () => {
    const a = generateDeviceKeys();
    const b = generateDeviceKeys();
    const body = remoteCommandBody(
      a.deviceId,
      {
        requestId: "req1",
        shell: "pwsh",
        command: "Get-Date",
        timeoutMs: 10_000,
      },
      b.deviceId,
    );
    expect(body).not.toBeNull();
    const frame = encryptFrame(body!, a, {
      deviceId: b.deviceId,
      ed25519PublicKey: b.ed25519.publicKey,
      x25519PublicKey: b.x25519.publicKey,
    });
    const parsed = parseFrame(serializeFrame(frame));
    expect(parsed).not.toBeNull();
    const opened = decryptFrame(parsed!, b, {
      deviceId: a.deviceId,
      ed25519PublicKey: a.ed25519.publicKey,
      x25519PublicKey: a.x25519.publicKey,
    });
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    expect(opened.body.payload.type).toBe("remote_command");

    const result = remoteCommandResultBody(
      b.deviceId,
      {
        requestId: "req1",
        ok: true,
        exitCode: 0,
        stdout: "ok",
        stderr: "",
      },
      a.deviceId,
    );
    expect(result?.payload.type).toBe("remote_command_result");
  });

  test("rejects empty command", () => {
    const body = remoteCommandBody("a", {
      requestId: "x",
      shell: "pwsh",
      command: "   ",
    });
    expect(body).toBeNull();
  });
});

describe("adb_screencap_request", () => {
  test("builds request body", () => {
    const body = adbScreencapRequestBody("phone", "req-shot");
    expect(body?.payload).toEqual({
      type: "adb_screencap_request",
      requestId: "req-shot",
    });
  });

  test("rejects empty request id", () => {
    expect(adbScreencapRequestBody("phone", "  ")).toBeNull();
  });
});

describe("screen_stream", () => {
  test("builds listening body with token", () => {
    const body = screenStreamBody("phone", {
      listening: true,
      port: 17393,
      urls: ["http://192.168.1.10:17393/"],
      accessToken: "abc123",
    });
    expect(body?.payload).toEqual({
      type: "screen_stream",
      listening: true,
      port: 17393,
      urls: ["http://192.168.1.10:17393/"],
      accessToken: "abc123",
    });
  });

  test("omits token when not listening", () => {
    const body = screenStreamBody("phone", {
      listening: false,
      port: 17393,
      urls: [],
      accessToken: "should-drop",
    });
    expect(body?.payload).toEqual({
      type: "screen_stream",
      listening: false,
      port: 17393,
      urls: [],
    });
  });

  test("rejects invalid port", () => {
    expect(
      screenStreamBody("phone", {
        listening: true,
        port: 0,
        urls: ["http://192.168.1.10:17393/"],
      }),
    ).toBeNull();
  });
});
