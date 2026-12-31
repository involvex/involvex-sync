/** Read-only connection checks from status the desktop already collects. */

export type DoctorSeverity = "ok" | "warn" | "fail";

export type DoctorCheck = {
  id: string;
  severity: DoctorSeverity;
  title: string;
  detail: string;
};

export type ConnectionDoctorInput = {
  listening: boolean;
  lanPort: number;
  peerCount: number;
  activePeerId: string | null;
  /** `"lan"` | `"relay"` when the active peer is reachable. */
  activePeerPath: "lan" | "relay" | null;
  activePeerRttMs: number | null;
  relayEnabled: boolean;
};

const HIGH_RTT_MS = 1000;

export function doctorOverall(checks: DoctorCheck[]): DoctorSeverity {
  if (checks.some((c) => c.severity === "fail")) return "fail";
  if (checks.some((c) => c.severity === "warn")) return "warn";
  return "ok";
}

export function buildConnectionDoctorChecks(
  input: ConnectionDoctorInput,
): DoctorCheck[] {
  const checks: DoctorCheck[] = [];

  if (input.listening) {
    checks.push({
      id: "lan_listen",
      severity: "ok",
      title: "LAN listener",
      detail: `Desktop is listening on TCP ${input.lanPort}.`,
    });
  } else {
    checks.push({
      id: "lan_listen",
      severity: "fail",
      title: "LAN listener",
      detail:
        "Desktop is not listening on the LAN port. Start involvex Sync and check the tray.",
    });
  }

  if (!input.listening) {
    checks.push({
      id: "firewall",
      severity: "fail",
      title: "Firewall hint",
      detail: `Nothing is accepting inbound TCP ${input.lanPort}. Allow involvex-sync-desktop.exe if Windows Firewall is blocking it.`,
    });
  } else {
    checks.push({
      id: "firewall",
      severity: "ok",
      title: "Firewall hint",
      detail: `If the phone cannot connect, allow inbound TCP ${input.lanPort} for involvex-sync-desktop.exe.`,
    });
  }

  if (input.peerCount === 0) {
    checks.push({
      id: "lan_socket",
      severity: "warn",
      title: "LAN path",
      detail: "No device is paired yet. Pair on the same Wi-Fi first.",
    });
  } else if (input.activePeerPath === "lan") {
    checks.push({
      id: "lan_socket",
      severity: "ok",
      title: "LAN path",
      detail: "Active peer is reachable on the LAN socket.",
    });
  } else if (input.activePeerPath === "relay") {
    checks.push({
      id: "lan_socket",
      severity: "warn",
      title: "LAN path",
      detail:
        "Active peer is not on LAN. The relay is carrying traffic; LAN is preferred at home.",
    });
  } else {
    checks.push({
      id: "lan_socket",
      severity: "fail",
      title: "LAN path",
      detail:
        "Active peer is not reachable on LAN. Confirm both devices share Wi-Fi and that client isolation is off.",
    });
  }

  if (input.activePeerPath === "relay") {
    checks.push({
      id: "relay_path",
      severity: "ok",
      title: "Relay path",
      detail: "Active peer is reachable through the relay.",
    });
  } else if (input.activePeerPath === "lan") {
    checks.push({
      id: "relay_path",
      severity: "ok",
      title: "Relay path",
      detail: input.relayEnabled
        ? "LAN is up; the relay stays available as a fallback."
        : "LAN is up. Relay fallback is turned off.",
    });
  } else if (input.relayEnabled) {
    checks.push({
      id: "relay_path",
      severity: "warn",
      title: "Relay path",
      detail:
        "Relay fallback is on, but the active peer is not reachable on LAN or relay.",
    });
  } else {
    checks.push({
      id: "relay_path",
      severity: "warn",
      title: "Relay path",
      detail: "Relay fallback is off and the active peer is not on LAN.",
    });
  }

  if (input.activePeerPath == null) {
    checks.push({
      id: "rtt",
      severity: input.peerCount === 0 ? "warn" : "fail",
      title: "Round-trip time",
      detail: "No live path, so RTT cannot be measured.",
    });
  } else if (input.activePeerRttMs == null) {
    checks.push({
      id: "rtt",
      severity: "warn",
      title: "Round-trip time",
      detail: "Peer is reachable, but no ping sample has arrived yet.",
    });
  } else if (input.activePeerRttMs > HIGH_RTT_MS) {
    checks.push({
      id: "rtt",
      severity: "warn",
      title: "Round-trip time",
      detail: `Latest RTT is ${input.activePeerRttMs} ms, which is high for this path.`,
    });
  } else {
    checks.push({
      id: "rtt",
      severity: "ok",
      title: "Round-trip time",
      detail: `Latest RTT is ${input.activePeerRttMs} ms via ${input.activePeerPath}.`,
    });
  }

  return checks;
}
