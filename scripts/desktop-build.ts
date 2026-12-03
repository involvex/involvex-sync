/**
 * Run a signed desktop release build. If TAURI_SIGNING_PRIVATE_KEY is unset,
 * load apps/desktop/src-tauri/updater.key (gitignored) automatically.
 *
 * Usage: bun run desktop:build [-- …tauri build args]
 */
import { existsSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const KEY_PATH = join(ROOT, "apps/desktop/src-tauri/updater.key");

if (!process.env.TAURI_SIGNING_PRIVATE_KEY) {
  if (!existsSync(KEY_PATH)) {
    console.error(
      "desktop-build: TAURI_SIGNING_PRIVATE_KEY is unset and " +
        "apps/desktop/src-tauri/updater.key is missing.\n" +
        "Generate a key with: cd apps/desktop && bun x tauri signer generate -w src-tauri/updater.key\n" +
        "Or set TAURI_SIGNING_PRIVATE_KEY to the private key contents / path.",
    );
    process.exit(1);
  }
  // Tauri accepts either the key string or a path for build/bundle.
  process.env.TAURI_SIGNING_PRIVATE_KEY = KEY_PATH;
  console.log(`desktop-build: using signing key at ${KEY_PATH}`);
}

if (process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD === undefined) {
  process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD = "";
}

const extra = process.argv.slice(2);
const proc = Bun.spawn(
  ["bun", "run", "--filter", "@involvex/desktop", "tauri", "build", ...extra],
  {
    cwd: ROOT,
    stdout: "inherit",
    stderr: "inherit",
    stdin: "inherit",
    env: process.env,
  },
);
process.exit(await proc.exited);
