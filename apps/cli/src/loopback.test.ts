import { describe, expect, test } from "bun:test";
import { resolveControlUrl } from "./controlUrl";

/**
 * Loopback `/v1/*` routes from `apps/desktop/src-tauri/src/control.rs`, and the
 * `isync` command that calls each one. The stub below speaks the same JSON
 * shapes; Rust tests cover the allowlist and PowerShell gate.
 *
 * GET  /v1/status                      isync status
 * GET  /v1/doctor                      isync doctor
 * GET  /v1/peers                       isync peers
 * POST /v1/peer                        isync peer use
 * GET  /v1/notes                       isync notes list
 * POST /v1/notes                       isync notes add
 * GET  /v1/clipboard/history           isync clipboard history
 * POST /v1/clipboard/history/resend    isync clipboard resend
 * POST /v1/file                        isync file
 * POST /v1/remote                      isync remote
 * POST /v1/show                        isync show
 * POST /v1/share                       isync share
 * POST /v1/clipboard                   isync clipboard push
 * POST /v1/find                        isync find
 * GET  /v1/phone                       isync phone
 * POST /v1/phone                       isync phone …
 * GET  /v1/calls                       isync calls
 * POST /v1/calls                       isync calls (refresh)
 * POST /v1/call                        isync call
 * GET  /v1/messages                    isync messages
 * POST /v1/messages                    isync messages send
 * GET  /v1/media                       isync media
 * POST /v1/media                       isync media <action>
 * POST /v1/speak                       isync speak
 * GET  /v1/location                    isync location
 * POST /v1/location                    isync location
 * GET  /v1/camera                      isync camera
 * POST /v1/camera                      isync camera
 * POST /v1/keyboard                    isync keyboard
 * POST /v1/screenshot                  isync screenshot
 * POST /v1/mirror                      isync mirror
 * POST /v1/escrcpy                     isync escrcpy
 * GET  /v1/ready                       (desktop readiness probe)
 */

const STATUS = {
  ok: true,
  control: true,
  peerConnected: true,
  listening: true,
  lanPort: 17391,
  windowVisible: false,
  activePeerId: "phone-1",
  peerCount: 1,
};

function startStub(opts?: { allowPwsh?: boolean }) {
  const allowPwsh = opts?.allowPwsh ?? false;
  let locationGets = 0;
  let cameraGets = 0;
  const posts = { location: 0, camera: 0 };
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(req) {
      const url = new URL(req.url);
      const body = req.method === "POST" ? await req.text() : "";
      if (req.method === "GET" && url.pathname === "/v1/status") {
        return Response.json(STATUS);
      }
      if (req.method === "GET" && url.pathname === "/v1/peers") {
        return Response.json([
          {
            deviceId: "phone-1",
            name: "Pixel",
            connected: true,
          },
        ]);
      }
      if (req.method === "POST" && url.pathname === "/v1/share") {
        const trimmed = body.trim();
        const candidate = trimmed.startsWith("{")
          ? ((JSON.parse(trimmed) as { url?: string }).url ?? "")
          : trimmed;
        if (!/^https?:\/\//i.test(candidate) || candidate.includes("@")) {
          return Response.json(
            { ok: false, error: "need an http(s) url" },
            { status: 400 },
          );
        }
        return Response.json({ ok: true }, { status: 202 });
      }
      if (req.method === "POST" && url.pathname === "/v1/location") {
        posts.location += 1;
        return Response.json({ ok: true }, { status: 202 });
      }
      if (req.method === "GET" && url.pathname === "/v1/location") {
        locationGets += 1;
        if (locationGets === 1) {
          return Response.json({
            requestId: "old-loc",
            lat: 1,
            lon: 2,
            ts: 1,
          });
        }
        return Response.json({
          requestId: "loc1",
          lat: 52.52,
          lon: 13.405,
          ts: Date.now(),
        });
      }
      if (req.method === "POST" && url.pathname === "/v1/camera") {
        posts.camera += 1;
        return Response.json({ ok: true }, { status: 202 });
      }
      if (req.method === "GET" && url.pathname === "/v1/camera") {
        cameraGets += 1;
        if (cameraGets === 1) {
          return Response.json({
            requestId: "old-cam",
            ok: true,
            path: "C:\\\\incoming\\\\old.jpg",
            ts: 1,
          });
        }
        return Response.json({
          requestId: "cam1",
          ok: true,
          path: "C:\\\\incoming\\\\cam1.jpg",
          ts: Date.now(),
        });
      }
      if (req.method === "POST" && url.pathname === "/v1/remote") {
        let parsed: { shell?: string; command?: string };
        try {
          parsed = JSON.parse(body) as { shell?: string; command?: string };
        } catch {
          return Response.json(
            { ok: false, error: "body must be JSON {shell, command}" },
            { status: 400 },
          );
        }
        if (
          (parsed.shell !== "termux" && parsed.shell !== "pwsh") ||
          !parsed.command
        ) {
          return Response.json(
            { ok: false, error: "body must be JSON {shell, command}" },
            { status: 400 },
          );
        }
        if (parsed.shell === "pwsh" && !allowPwsh) {
          return Response.json(
            { ok: false, error: "remote PowerShell is disabled" },
            { status: 403 },
          );
        }
        return Response.json({ ok: true }, { status: 202 });
      }
      return Response.json({ ok: false, error: "not found" }, { status: 404 });
    },
  });
  return Object.assign(server, { posts });
}

async function runIsync(
  args: string[],
  controlUrl: string,
): Promise<{ code: number; stdout: string; stderr: string }> {
  const proc = Bun.spawn(
    ["bun", "run", `${import.meta.dir}/isync.ts`, ...args],
    {
      stdout: "pipe",
      stderr: "pipe",
      env: { ...process.env, ISYNC_CONTROL_URL: controlUrl },
    },
  );
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return { code, stdout, stderr };
}

describe("resolveControlUrl", () => {
  test("defaults to the loopback control port", () => {
    expect(resolveControlUrl(undefined)).toBe("http://127.0.0.1:17392");
  });

  test("accepts only loopback http overrides", () => {
    expect(resolveControlUrl("http://127.0.0.1:34567")).toBe(
      "http://127.0.0.1:34567",
    );
    expect(resolveControlUrl("http://localhost:34567")).toBe(
      "http://localhost:34567",
    );
    expect(resolveControlUrl("http://example.com:17392")).toBe(
      "http://127.0.0.1:17392",
    );
    expect(resolveControlUrl("https://127.0.0.1:17392")).toBe(
      "http://127.0.0.1:17392",
    );
  });
});

describe("isync against a stub loopback API", () => {
  test("status --json prints the control snapshot", async () => {
    const server = startStub();
    try {
      const result = await runIsync(
        ["--json", "status"],
        `http://127.0.0.1:${server.port}`,
      );
      expect(result.code).toBe(0);
      const parsed = JSON.parse(result.stdout) as {
        ok: boolean;
        lanPort: number;
      };
      expect(parsed.ok).toBe(true);
      expect(parsed.lanPort).toBe(17391);
    } finally {
      void server.stop(true);
    }
  });

  test("status human output mentions the desktop", async () => {
    const server = startStub();
    try {
      const result = await runIsync(
        ["status"],
        `http://127.0.0.1:${server.port}`,
      );
      expect(result.code).toBe(0);
      expect(result.stdout.toLowerCase()).toContain("lan");
    } finally {
      void server.stop(true);
    }
  });

  test("share rejects a non-http URL before calling the desktop", async () => {
    const server = startStub();
    try {
      const result = await runIsync(
        ["share", "javascript:alert(1)"],
        `http://127.0.0.1:${server.port}`,
      );
      expect(result.code).toBe(1);
      expect(result.stderr).toContain("need an http(s) url");
    } finally {
      void server.stop(true);
    }
  });

  test("disabled PowerShell surfaces the desktop error and exits non-zero", async () => {
    const server = startStub({ allowPwsh: false });
    try {
      const result = await runIsync(
        ["remote", "pwsh", "Get-Date"],
        `http://127.0.0.1:${server.port}`,
      );
      expect(result.code).toBe(1);
      expect(result.stderr).toContain("remote PowerShell is disabled");
    } finally {
      void server.stop(true);
    }
  });

  test("allowed PowerShell is accepted", async () => {
    const server = startStub({ allowPwsh: true });
    try {
      const result = await runIsync(
        ["remote", "pwsh", "Get-Date"],
        `http://127.0.0.1:${server.port}`,
      );
      expect(result.code).toBe(0);
      expect(result.stdout).toContain("remote pwsh requested");
    } finally {
      void server.stop(true);
    }
  });

  test("location --json prints the last fix", async () => {
    const server = startStub();
    try {
      const result = await runIsync(
        ["--json", "location"],
        `http://127.0.0.1:${server.port}`,
      );
      expect(result.code).toBe(0);
      const parsed = JSON.parse(result.stdout) as { lat: number; lon: number };
      expect(parsed.lat).toBe(52.52);
      expect(parsed.lon).toBe(13.405);
      expect(server.posts.location).toBe(1);
    } finally {
      void server.stop(true);
    }
  });

  test("camera prints the saved path", async () => {
    const server = startStub();
    try {
      const result = await runIsync(
        ["camera"],
        `http://127.0.0.1:${server.port}`,
      );
      expect(result.code).toBe(0);
      expect(result.stdout).toContain("cam1.jpg");
      expect(server.posts.camera).toBe(1);
    } finally {
      void server.stop(true);
    }
  });

  test("unreachable desktop exits 2", async () => {
    const result = await runIsync(["status"], "http://127.0.0.1:1");
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("desktop app not reachable");
  });
});
