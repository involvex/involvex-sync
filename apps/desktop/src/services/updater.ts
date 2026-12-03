/** Result of a packaged update check / install attempt. */
export type UpdateCheckResult =
  | { kind: "upToDate" }
  | { kind: "installed"; version: string }
  | { kind: "error"; message: string };

/** Minimal update handle returned by the Tauri updater plugin. */
export type UpdateHandle = {
  version: string;
  downloadAndInstall: (
    onEvent?: (event: unknown) => void,
  ) => Promise<void>;
};

export type CheckFn = () => Promise<UpdateHandle | null>;
export type RelaunchFn = () => Promise<void>;

/**
 * Check GitHub Releases for a newer build, download + install it, then
 * relaunch. Callers pass the plugin `check` / `relaunch` so unit tests can
 * inject fakes without loading the Tauri runtime.
 */
export async function checkAndInstallUpdate(
  check: CheckFn,
  relaunch: RelaunchFn,
): Promise<UpdateCheckResult> {
  try {
    const update = await check();
    if (!update) {
      return { kind: "upToDate" };
    }
    await update.downloadAndInstall();
    await relaunch();
    return { kind: "installed", version: update.version };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { kind: "error", message };
  }
}

/** Human-readable status for the Settings row. */
export function formatUpdateStatus(result: UpdateCheckResult): string {
  switch (result.kind) {
    case "upToDate":
      return "Up to date";
    case "installed":
      return `Installed ${result.version} — restarting…`;
    case "error":
      return result.message;
  }
}
