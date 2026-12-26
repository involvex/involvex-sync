/**
 * Cut a desktop GitHub Release: bump versions, write CHANGELOG, commit, tag, push.
 *
 * Usage:
 *   bun run release                 # patch (default)
 *   bun run release -- minor
 *   bun run release -- 0.2.0
 *   bun run release -- prerelease --preid beta
 *   bun run release -- --dry-run
 *   bun run release -- patch --force   # allow dirty tree
 */
import { existsSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const DESKTOP = join(ROOT, "apps/desktop");
const PACKAGE_JSON = join(DESKTOP, "package.json");
const TAURI_CONF = join(DESKTOP, "src-tauri/tauri.conf.json");
const CARGO_TOML = join(DESKTOP, "src-tauri/Cargo.toml");
const CARGO_LOCK = join(DESKTOP, "src-tauri/Cargo.lock");
const CHANGELOG = join(ROOT, "CHANGELOG.md");

const INCREMENTS = new Set([
  "patch",
  "minor",
  "major",
  "prepatch",
  "preminor",
  "premajor",
  "prerelease",
  "from-git",
]);

type Args = {
  increment: string;
  preid: string | null;
  dryRun: boolean;
  force: boolean;
};

function parseArgs(argv: string[]): Args {
  let increment = "patch";
  let preid: string | null = null;
  let dryRun = false;
  let force = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === undefined) continue;
    if (arg === "--dry-run") {
      dryRun = true;
      continue;
    }
    if (arg === "--force" || arg === "-f") {
      force = true;
      continue;
    }
    if (arg === "--preid") {
      preid = argv[++i] ?? null;
      if (!preid) die("--preid requires a value");
      continue;
    }
    if (arg.startsWith("--preid=")) {
      preid = arg.slice("--preid=".length);
      continue;
    }
    if (arg.startsWith("-")) {
      die(`unknown flag: ${arg}`);
    }
    increment = arg;
  }

  if (
    !INCREMENTS.has(increment) &&
    !/^\d+\.\d+\.\d+([.-].+)?$/.test(increment)
  ) {
    die(
      `invalid increment '${increment}' (use patch|minor|major|prerelease|x.y.z)`,
    );
  }

  return { increment, preid, dryRun, force };
}

function die(message: string): never {
  console.error(`release: ${message}`);
  process.exit(1);
}

async function sh(
  cmd: string[],
  opts: { cwd?: string; allowFail?: boolean } = {},
): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  const proc = Bun.spawn(cmd, {
    cwd: opts.cwd ?? ROOT,
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (exitCode !== 0 && !opts.allowFail) {
    die(
      `${cmd.join(" ")} failed (${exitCode})\n${stderr.trim() || stdout.trim()}`,
    );
  }
  return { stdout: stdout.trim(), stderr: stderr.trim(), exitCode };
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function groupCommits(subjects: string[]): Record<string, string[]> {
  const groups = {
    Features: [] as string[],
    Fixes: [] as string[],
    Docs: [] as string[],
    Other: [] as string[],
  };
  for (const subject of subjects) {
    const m =
      /^(feat|fix|docs|chore|refactor|test|ci|perf)(\([^)]+\))?!?:\s*(.*)$/i.exec(
        subject,
      );
    const rest = (m?.[3] || subject).trim() || subject;
    const type = (m?.[1] || "").toLowerCase();
    if (type === "feat") groups.Features.push(rest);
    else if (type === "fix") groups.Fixes.push(rest);
    else if (type === "docs") groups.Docs.push(rest);
    else groups.Other.push(rest);
  }
  return groups;
}

function renderChangelogSection(
  version: string,
  date: string,
  subjects: string[],
): string {
  const lines = [`## [${version}] - ${date}`, ""];
  if (subjects.length === 0) {
    lines.push("- No user-facing changes since the previous tag.", "");
    return lines.join("\n");
  }
  const groups = groupCommits(subjects);
  for (const [title, items] of Object.entries(groups)) {
    if (items.length === 0) continue;
    lines.push(`### ${title}`, "");
    for (const item of items) lines.push(`- ${item}`);
    lines.push("");
  }
  return lines.join("\n");
}

async function syncDesktopVersions(
  version: string,
  dryRun: boolean,
): Promise<void> {
  const tauri = (await Bun.file(TAURI_CONF).json()) as { version: string };
  tauri.version = version;
  if (!dryRun) {
    await Bun.write(TAURI_CONF, `${JSON.stringify(tauri, null, 2)}\n`);
  }

  let cargo = await Bun.file(CARGO_TOML).text();
  cargo = cargo.replace(/^version\s*=\s*"[^"]+"/m, `version = "${version}"`);
  if (!dryRun) await Bun.write(CARGO_TOML, cargo);

  let lock = await Bun.file(CARGO_LOCK).text();
  lock = lock.replace(
    /(name = "involvex-sync-desktop"\n)version = "[^"]+"/,
    `$1version = "${version}"`,
  );
  if (!dryRun) await Bun.write(CARGO_LOCK, lock);
}

async function writeChangelog(
  version: string,
  subjects: string[],
  dryRun: boolean,
): Promise<string> {
  const section = renderChangelogSection(version, todayUtc(), subjects);
  const existing = existsSync(CHANGELOG)
    ? await Bun.file(CHANGELOG).text()
    : "# Changelog\n\n";
  const withoutDup = existing.replace(
    new RegExp(
      `## \\[${version.replace(/\./g, "\\.")}\\][\\s\\S]*?(?=\\n## |$)`,
    ),
    "",
  );
  const headerMatch = /^(# Changelog\s*\n+)/.exec(withoutDup);
  const header = headerMatch?.[1] ?? "# Changelog\n\n";
  const body = withoutDup.slice(header.length).replace(/^\n+/, "");
  const next = `${header}${section}${body ? `\n${body}` : ""}`.replace(
    /\n{3,}/g,
    "\n\n",
  );
  if (!dryRun)
    await Bun.write(CHANGELOG, next.endsWith("\n") ? next : `${next}\n`);
  return section;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  const { stdout: branch } = await sh(["git", "branch", "--show-current"]);
  if (branch && branch !== "main" && branch !== "master" && !args.force) {
    die(`on branch '${branch}' — switch to main or pass --force`);
  }

  if (!args.dryRun) {
    const dirty = await sh(["git", "status", "--porcelain"]);
    if (dirty.stdout && !args.force) {
      die("working tree not clean — commit/stash or pass --force");
    }
  }

  const lastTag = await sh(["git", "describe", "--tags", "--abbrev=0"], {
    allowFail: true,
  });
  const range =
    lastTag.exitCode === 0 && lastTag.stdout
      ? `${lastTag.stdout}..HEAD`
      : "HEAD";

  const log = await sh([
    "git",
    "log",
    range,
    "--pretty=format:%s",
    "--no-merges",
  ]);
  const subjects = log.stdout
    ? log.stdout
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const versionArgs = ["pm", "version", args.increment, "--no-git-tag-version"];
  if (args.preid) versionArgs.push("--preid", args.preid);
  if (args.dryRun) versionArgs.push("--dry-run");

  console.log(`release: bun ${versionArgs.join(" ")} (in apps/desktop)`);
  const bumped = await sh(["bun", ...versionArgs], { cwd: DESKTOP });
  const newVersion = (
    args.dryRun
      ? bumped.stdout.replace(/^v/, "")
      : ((await Bun.file(PACKAGE_JSON).json()) as { version: string }).version
  ).replace(/^v/, "");

  if (!newVersion) die("could not determine new version");

  console.log(
    `release: ${lastTag.stdout || "(no previous tag)"} → v${newVersion}`,
  );

  await syncDesktopVersions(newVersion, args.dryRun);
  const section = await writeChangelog(newVersion, subjects, args.dryRun);

  if (args.dryRun) {
    console.log("\n--- changelog preview ---\n");
    console.log(section.trimEnd());
    console.log("\n--- dry-run: no commit, tag, or push ---");
    return;
  }

  // Re-check package.json matches (bun already wrote it).
  const pkg = (await Bun.file(PACKAGE_JSON).json()) as { version: string };
  if (pkg.version !== newVersion) {
    die(`package.json is ${pkg.version}, expected ${newVersion}`);
  }

  await sh([
    "git",
    "add",
    "CHANGELOG.md",
    "apps/desktop/package.json",
    "apps/desktop/src-tauri/tauri.conf.json",
    "apps/desktop/src-tauri/Cargo.toml",
    "apps/desktop/src-tauri/Cargo.lock",
  ]);

  const tag = `v${newVersion}`;
  const commitMsg = `chore(release): ${tag}`;
  await sh(["git", "commit", "-m", commitMsg]);
  await sh(["git", "tag", "-a", tag, "-m", section.trimEnd()]);
  await sh(["git", "push", "origin", "HEAD"]);
  await sh(["git", "push", "origin", tag]);

  console.log(`release: pushed ${tag} — release workflow should start`);
  console.log(
    `release: https://github.com/involvex/involvex-sync/actions/workflows/release.yml`,
  );
}

await main();
