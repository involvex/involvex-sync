#Requires -Version 5.1
<#
.SYNOPSIS
  Send a file or Internet shortcut to the active phone via involvex Sync desktop (loopback control API).
#>
param(
  [Parameter(Mandatory = $true, Position = 0)]
  [string]$Path
)

$ErrorActionPreference = "Stop"
. "$PSScriptRoot/send-to-phone-lib.ps1"

$ControlBase = "http://127.0.0.1:17392"

$literal = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Path)

if (-not (Test-Path -LiteralPath $literal -PathType Leaf)) {
  Write-Error "Not a file: $literal"
}

$shortcutUrl = Get-InvolvexInternetShortcutUrl -FilePath $literal
if ($null -ne $shortcutUrl) {
  if (-not (Test-InvolvexAllowedHttpUrl -Url $shortcutUrl)) {
    Write-Error "URL not allowed: $shortcutUrl"
  }
  Invoke-InvolvexControl -ControlBase $ControlBase -RelativePath "/v1/share" -Body $shortcutUrl
  exit 0
}

Invoke-InvolvexControl -ControlBase $ControlBase -RelativePath "/v1/file" -Body $literal
exit 0