import { describe, expect, test } from "bun:test";
import { completionScript, parseCompletionShell } from "./completions";

describe("isync completions", () => {
  test("parseCompletionShell accepts powershell aliases", () => {
    expect(parseCompletionShell("powershell")).toBe("powershell");
    expect(parseCompletionShell("pwsh")).toBe("powershell");
    expect(parseCompletionShell("PowerShell")).toBe("powershell");
    expect(parseCompletionShell("fish")).toBeNull();
    expect(parseCompletionShell(undefined)).toBeNull();
  });

  test("powershell script registers a native isync completer", () => {
    const script = completionScript("powershell");
    expect(script).toContain(
      "Register-ArgumentCompleter -Native -CommandName isync",
    );
    expect(script).toContain("isync completions powershell");
    expect(script).toContain("'completions'");
    expect(script).toContain("'powershell', 'pwsh', 'bash', 'zsh'");
    expect(script).toContain("'media'");
    expect(script).toContain("'messages'");
    expect(script).toContain("'calls'");
    expect(script).toContain("'call'");
  });

  test("bash and zsh scripts include the completions command", () => {
    expect(completionScript("bash")).toContain("completions");
    expect(completionScript("zsh")).toContain('"completions"');
  });
});
