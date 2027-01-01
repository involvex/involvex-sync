#compdef isync
# isync zsh completion — generated from apps/cli/src/completions.ts
# Install: isync completions zsh > "${fpath[1]}/_isync"
# Or: source <(isync completions zsh)

_isync() {
  local -a commands
  commands=("status" "doctor" "show" "find" "speak" "messages" "calls" "call" "media" "phone" "location" "camera" "share" "peers" "peer" "notes" "file" "remote" "clipboard" "keyboard" "screenshot" "mirror" "escrcpy" "completions")

  _arguments -C \
    '--json[Machine-readable JSON for status/peers/notes/clipboard history]' \
    '(-h --help)'{-h,--help}'[Show help]' \
    '1:command:->cmds' \
    '*::arg:->args'

  case $state in
    cmds)
      _describe -t commands 'isync command' commands
      ;;
    args)
      case $words[1] in
    "status") ;;
    "doctor") ;;
    "show") ;;
    "find") ;;
    "speak") ;;
    "messages")
      _values 'subcommand' 'send'
      ;;
    "calls") ;;
    "call") ;;
    "media")
      _values 'subcommand' 'play' 'pause' 'play_pause' 'next' 'prev' 'volume_up' 'volume_down'
      ;;
    "phone")
      _values 'subcommand' 'torch' 'dnd' 'ringer' 'volume' 'brightness'
      ;;
    "location") ;;
    "camera") ;;
    "share") ;;
    "peers") ;;
    "peer")
      _values 'subcommand' 'use'
      ;;
    "notes")
      _values 'subcommand' 'list' 'add'
      ;;
    "file") ;;
    "remote")
      _values 'subcommand' 'termux' 'pwsh'
      ;;
    "clipboard")
      _values 'subcommand' 'get' 'set' 'push' 'history' 'resend'
      ;;
    "keyboard")
      _values 'subcommand' 'type' 'key'
      ;;
    "screenshot") ;;
    "mirror")
      _values 'subcommand' 'start' 'stop'
      ;;
    "escrcpy")
      _values 'subcommand' 'open'
      ;;
    "completions")
      _values 'subcommand' 'powershell' 'pwsh' 'bash' 'zsh'
      ;;
      esac
      ;;
  esac
}

_isync "$@"
