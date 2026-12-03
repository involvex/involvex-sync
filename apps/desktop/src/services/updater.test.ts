import { describe, expect, test } from "bun:test";
import {
  checkAndInstallUpdate,
  formatUpdateStatus,
  type UpdateHandle,
} from "./updater";

describe("checkAndInstallUpdate", () => {
  test("returns upToDate when check finds nothing", async () => {
    const result = await checkAndInstallUpdate(
      () => Promise.resolve(null),
      () => Promise.reject(new Error("relaunch should not run")),
    );
    expect(result).toEqual({ kind: "upToDate" });
  });

  test("downloads, installs, and relaunches when an update exists", async () => {
    let installed = false;
    let relaunched = false;
    const update: UpdateHandle = {
      version: "0.2.0",
      downloadAndInstall: () => {
        installed = true;
        return Promise.resolve();
      },
    };
    const result = await checkAndInstallUpdate(
      () => Promise.resolve(update),
      () => {
        relaunched = true;
        return Promise.resolve();
      },
    );
    expect(installed).toBe(true);
    expect(relaunched).toBe(true);
    expect(result).toEqual({ kind: "installed", version: "0.2.0" });
  });

  test("returns error when check throws", async () => {
    const result = await checkAndInstallUpdate(
      () => Promise.reject(new Error("network down")),
      () => Promise.resolve(),
    );
    expect(result).toEqual({ kind: "error", message: "network down" });
  });

  test("returns error when downloadAndInstall throws", async () => {
    const update: UpdateHandle = {
      version: "0.2.0",
      downloadAndInstall: () => Promise.reject(new Error("sig mismatch")),
    };
    const result = await checkAndInstallUpdate(
      () => Promise.resolve(update),
      () => Promise.reject(new Error("relaunch should not run")),
    );
    expect(result).toEqual({ kind: "error", message: "sig mismatch" });
  });
});

describe("formatUpdateStatus", () => {
  test("formats each result kind", () => {
    expect(formatUpdateStatus({ kind: "upToDate" })).toBe("Up to date");
    expect(formatUpdateStatus({ kind: "installed", version: "1.2.3" })).toBe(
      "Installed 1.2.3 — restarting…",
    );
    expect(formatUpdateStatus({ kind: "error", message: "offline" })).toBe(
      "offline",
    );
  });
});
