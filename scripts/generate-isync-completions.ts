#!/usr/bin/env bun
/**
 * Generate Bash / Zsh / PowerShell completions from apps/cli/src/commandTree.ts.
 * Run: bun run scripts/generate-isync-completions.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { completionScript } from "../apps/cli/src/completions";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "scripts", "completions");
mkdirSync(outDir, { recursive: true });

writeFileSync(join(outDir, "isync.bash"), completionScript("bash"), "utf8");
writeFileSync(join(outDir, "isync.zsh"), completionScript("zsh"), "utf8");
writeFileSync(
  join(outDir, "isync.ps1"),
  completionScript("powershell"),
  "utf8",
);
console.log(`wrote completions to ${outDir}`);
