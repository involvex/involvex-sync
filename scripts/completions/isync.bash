# isync bash completion — generated from apps/cli/src/completions.ts
# Install: isync completions bash > ~/.local/share/bash-completion/completions/isync
# Or: source <(isync completions bash)

_isync() {
  local cur prev
  COMPREPLY=()
  cur="${COMP_WORDS[COMP_CWORD]}"
  prev="${COMP_WORDS[COMP_CWORD-1]}"

  # Skip global flags when finding the command word.
  local cmd=""
  local i
  for ((i = 1; i < COMP_CWORD; i++)); do
    case "${COMP_WORDS[i]}" in
      --json|--help|-h) continue ;;
      *) cmd="${COMP_WORDS[i]}"; break ;;
    esac
  done

  if [[ -z "$cmd" ]]; then
    COMPREPLY=( $(compgen -W "status doctor show find speak messages calls call media phone location camera share peers peer notes file remote clipboard keyboard screenshot mirror escrcpy completions --json --help -h" -- "$cur") )
    return
  fi

  case "$cmd" in
    messages)
      COMPREPLY=( $(compgen -W "send" -- "$cur") )
      return
      ;;
    media)
      COMPREPLY=( $(compgen -W "play pause play_pause next prev volume_up volume_down" -- "$cur") )
      return
      ;;
    phone)
      COMPREPLY=( $(compgen -W "torch dnd ringer volume brightness" -- "$cur") )
      return
      ;;
    share)
      COMPREPLY=( $(compgen -W "--at" -- "$cur") )
      return
      ;;
    peer)
      COMPREPLY=( $(compgen -W "use" -- "$cur") )
      return
      ;;
    notes)
      COMPREPLY=( $(compgen -W "list add" -- "$cur") )
      return
      ;;
    remote)
      COMPREPLY=( $(compgen -W "termux pwsh" -- "$cur") )
      return
      ;;
    clipboard)
      COMPREPLY=( $(compgen -W "get set push history resend --query" -- "$cur") )
      return
      ;;
    keyboard)
      COMPREPLY=( $(compgen -W "type key" -- "$cur") )
      return
      ;;
    mirror)
      COMPREPLY=( $(compgen -W "start stop" -- "$cur") )
      return
      ;;
    escrcpy)
      COMPREPLY=( $(compgen -W "open" -- "$cur") )
      return
      ;;
    completions)
      COMPREPLY=( $(compgen -W "powershell pwsh bash zsh" -- "$cur") )
      return
      ;;
  esac
}

complete -F _isync isync
