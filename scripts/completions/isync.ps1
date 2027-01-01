# isync PowerShell completion — generated from apps/cli/src/completions.ts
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

  $completions = @('status', 'doctor', 'show', 'find', 'speak', 'messages', 'calls', 'call', 'media', 'phone', 'location', 'camera', 'share', 'peers', 'peer', 'notes', 'file', 'remote', 'clipboard', 'keyboard', 'screenshot', 'mirror', 'escrcpy', 'completions', '--json', '--help')
  if ($cmd) {
    switch ($cmd) {
        'messages' { $completions = @('send') }
        'media' { $completions = @('play', 'pause', 'play_pause', 'next', 'prev', 'volume_up', 'volume_down') }
        'phone' { $completions = @('torch', 'dnd', 'ringer', 'volume', 'brightness') }
        'share' { $completions = @('--at') }
        'peer' { $completions = @('use') }
        'notes' { $completions = @('list', 'add') }
        'remote' { $completions = @('termux', 'pwsh') }
        'clipboard' { $completions = @('get', 'set', 'push', 'history', 'resend', '--query') }
        'keyboard' { $completions = @('type', 'key') }
        'mirror' { $completions = @('start', 'stop') }
        'escrcpy' { $completions = @('open') }
        'completions' { $completions = @('powershell', 'pwsh', 'bash', 'zsh') }
      default { $completions = @() }
    }
  }

  $completions |
    Where-Object { $_ -like "$wordToComplete*" } |
    ForEach-Object {
      [System.Management.Automation.CompletionResult]::new($_, $_, 'ParameterValue', $_)
    }
}
