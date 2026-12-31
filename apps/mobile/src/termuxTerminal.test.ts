import { describe, expect, test } from "bun:test";
import {
  TERMUX_TERMINAL_DAEMON_PY,
  TERMUX_TERMINAL_PORT,
  terminalDaemonSpec,
} from "./termuxTerminal";

describe("termux terminal daemon", () => {
  test("binds loopback and uses python stdin spec", () => {
    expect(TERMUX_TERMINAL_PORT).toBe(17394);
    expect(TERMUX_TERMINAL_DAEMON_PY).toContain("127.0.0.1");
    expect(TERMUX_TERMINAL_DAEMON_PY).toContain("pty.openpty");
    const spec = terminalDaemonSpec();
    expect(spec.commandPath.endsWith("/bin/python3")).toBe(true);
    expect(spec.stdin).toBe(TERMUX_TERMINAL_DAEMON_PY);
    expect(spec.background).toBe(true);
  });
});
