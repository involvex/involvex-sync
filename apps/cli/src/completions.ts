/**
 * Shell completion scripts generated from commandTree.ts.
 * `isync completions <shell>` prints these; scripts/generate-isync-completions.ts
 * writes the same text under scripts/completions/.
 */

import { COMMAND_TREE, GLOBAL_FLAGS, TOP_LEVEL_COMMANDS } from "./commandTree";

export const COMPLETION_SHELLS = ["powershell", "bash", "zsh"] as const;
export type CompletionShell = (typeof COMPLETION_SHELLS)[number];

const SHELL_ALIASES: Record<string, CompletionShell> = {
  powershell: "powershell",
  pwsh: "powershell",
  bash: "bash",
  zsh: "zsh",
};

export function parseCompletionShell(
  value: string | undefined,
): CompletionShell | null {
  if (!value) return null;
  return SHELL_ALIASES[value.trim().toLowerCase()] ?? null;
}

const tops = TOP_LEVEL_COMMANDS.join(" ");
const globals = GLOBAL_FLAGS.filter((f) => f.startsWith("-")).join(" ");

function bash(): string {
  const cases: string[] = [];
  for (const [cmd, meta] of Object.entries(COMMAND_TREE)) {
    if (!meta.subs?.length && !meta.flags?.length) continue;
    const words = [...(meta.subs ?? []), ...(meta.flags ?? [])].join(" ");
    cases.push(`    ${cmd})
      COMPREPLY=( $(compgen -W "${words}" -- "$cur") )
      return
      ;;`);
  }
  return `# isync bash completion — generated from apps/cli/src/completions.ts
# Install: isync completions bash > ~/.local/share/bash-completion/completions/isync
# Or: source <(isync completions bash)

_isync() {
  local cur prev
  COMPREPLY=()
  cur="\${COMP_WORDS[COMP_CWORD]}"
  prev="\${COMP_WORDS[COMP_CWORD-1]}"

  # Skip global flags when finding the command word.
  local cmd=""
  local i
  for ((i = 1; i < COMP_CWORD; i++)); do
    case "\${COMP_WORDS[i]}" in
      --json|--help|-h) continue ;;
      *) cmd="\${COMP_WORDS[i]}"; break ;;
    esac
  done

  if [[ -z "$cmd" ]]; then
    COMPREPLY=( $(compgen -W "${tops} ${globals}" -- "$cur") )
    return
  fi

  case "$cmd" in
${cases.join("\n")}
  esac
}

complete -F _isync isync
`;
}

function zsh(): string {
  const subSpecs: string[] = [];
  for (const [cmd, meta] of Object.entries(COMMAND_TREE)) {
    if (!meta.subs?.length) {
      subSpecs.push(`    "${cmd}") ;;`);
      continue;
    }
    const joined = meta.subs.map((s) => `'${s}'`).join(" ");
    subSpecs.push(`    "${cmd}")
      _values 'subcommand' ${joined}
      ;;`);
  }
  return `#compdef isync
# isync zsh completion — generated from apps/cli/src/completions.ts
# Install: isync completions zsh > "\${fpath[1]}/_isync"
# Or: source <(isync completions zsh)

_isync() {
  local -a commands
  commands=(${TOP_LEVEL_COMMANDS.map((c) => `"${c}"`).join(" ")})

  _arguments -C \\
    '--json[Machine-readable JSON for status/peers/notes/clipboard history]' \\
    '(-h --help)'{-h,--help}'[Show help]' \\
    '1:command:->cmds' \\
    '*::arg:->args'

  case $state in
    cmds)
      _describe -t commands 'isync command' commands
      ;;
    args)
      case $words[1] in
${subSpecs.join("\n")}
      esac
      ;;
  esac
}

_isync "$@"
`;
}

function powershell(): string {
  const branch: string[] = [];
  for (const [cmd, meta] of Object.entries(COMMAND_TREE)) {
    if (!meta.subs?.length && !meta.flags?.length) continue;
    const words = [...(meta.subs ?? []), ...(meta.flags ?? [])]
      .map((w) => `'${w}'`)
      .join(", ");
    branch.push(`        '${cmd}' { $completions = @(${words}) }`);
  }
  return `# isync PowerShell completion — generated from apps/cli/src/completions.ts
# Install (current user session):
#   isync completions powershell | Out-String | Invoke-Expression
# Persist:
#   isync completions powershell | Add-Content $PROFILE

Register-ArgumentCompleter -Native -CommandName isync -ScriptBlock {
  param($wordToComplete, $commandAst, $cursorPosition)

  $tokens = @($commandAst.CommandElements | ForEach-Object { $_.ToString() })
  if ($tokens.Count -eq 0) { return }

  $cmd = $null
  foreach ($t in $tokens | Select-Object -Skip 1) {
    if ($t -in @('--json', '--help', '-h')) { continue }
    $cmd = $t
    break
  }

  $completions = @(${TOP_LEVEL_COMMANDS.map((c) => `'${c}'`).join(", ")}, '--json', '--help')
  if ($cmd) {
    switch ($cmd) {
${branch.join("\n")}
      default { $completions = @() }
    }
  }

  $completions |
    Where-Object { $_ -like "$wordToComplete*" } |
    ForEach-Object {
      [System.Management.Automation.CompletionResult]::new($_, $_, 'ParameterValue', $_)
    }
}
`;
}

export function completionScript(shell: CompletionShell): string {
  switch (shell) {
    case "powershell":
      return powershell();
    case "bash":
      return bash();
    case "zsh":
      return zsh();
    default: {
      const _exhaustive: never = shell;
      throw new Error(`unsupported shell: ${String(_exhaustive)}`);
    }
  }
}
