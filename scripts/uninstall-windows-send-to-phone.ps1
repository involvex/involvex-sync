#Requires -Version 5.1
<#
.SYNOPSIS
  Remove per-user Explorer context menu "An Handy senden" (HKCU).
#>
$ErrorActionPreference = "Stop"

$ShellKey = "HKCU:\Software\Classes\*\shell\InvolvexSyncSendToPhone"

if (Test-Path -LiteralPath $ShellKey) {
  Remove-Item -LiteralPath $ShellKey -Recurse -Force
  Write-Host "Removed $ShellKey"
}
else {
  Write-Host "Context menu not installed ($ShellKey)"
}