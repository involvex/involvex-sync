import { describe, expect, test } from "bun:test";
import { buildConnectionDoctorChecks, doctorOverall } from "./connectionDoctor";

const lanOk = {
  listening: true,
  lanPort: 17391,
  peerCount: 1,
  activePeerId: "phone-1",
  activePeerPath: "lan" as const,
  activePeerRttMs: 24,
  relayEnabled: true,
};

describe("connectionDoctor", () => {
  test("LAN-paired with a fresh RTT is all ok", () => {
    const checks = buildConnectionDoctorChecks(lanOk);
    expect(doctorOverall(checks)).toBe("ok");
    expect(checks.map((c) => c.id)).toEqual([
      "lan_listen",
      "firewall",
      "lan_socket",
      "relay_path",
      "rtt",
    ]);
    expect(checks.every((c) => c.severity === "ok")).toBe(true);
  });

  test("relay path warns on LAN without failing the relay check", () => {
    const checks = buildConnectionDoctorChecks({
      ...lanOk,
      activePeerPath: "relay",
      activePeerRttMs: 180,
    });
    const lan = checks.find((c) => c.id === "lan_socket");
    const relay = checks.find((c) => c.id === "relay_path");
    expect(lan?.severity).toBe("warn");
    expect(relay?.severity).toBe("ok");
    expect(doctorOverall(checks)).toBe("warn");
  });

  test("listener down fails LAN and firewall checks", () => {
    const checks = buildConnectionDoctorChecks({
      ...lanOk,
      listening: false,
      activePeerPath: null,
      activePeerRttMs: null,
    });
    expect(checks.find((c) => c.id === "lan_listen")?.severity).toBe("fail");
    expect(checks.find((c) => c.id === "firewall")?.severity).toBe("fail");
    expect(doctorOverall(checks)).toBe("fail");
  });

  test("high RTT is a warning, missing sample is a warning", () => {
    const high = buildConnectionDoctorChecks({
      ...lanOk,
      activePeerRttMs: 1500,
    });
    expect(high.find((c) => c.id === "rtt")?.severity).toBe("warn");

    const missing = buildConnectionDoctorChecks({
      ...lanOk,
      activePeerRttMs: null,
    });
    expect(missing.find((c) => c.id === "rtt")?.severity).toBe("warn");
  });
});
