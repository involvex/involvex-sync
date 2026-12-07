#Requires -Version 5.1
<#
.SYNOPSIS
  Install per-user Explorer context menu "An Handy senden" (HKCU, no admin).
#>
$ErrorActionPreference = "Stop"

$MenuName = "An Handy senden"
$ShellKey = "HKCU:\Software\Classes\*\shell\InvolvexSyncSendToPhone"
$CommandKey = Join-Path $ShellKey "command"
$ScriptPath = Join-Path $PSScriptRoot "send-to-phone.ps1"

if (-not (Test-Path -LiteralPath $ScriptPath)) {
  Write-Error "Missing helper script: $ScriptPath"
}

$command = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$ScriptPath`" `"%1`""

New-Item -Path $ShellKey -Force | Out-Null
Set-ItemProperty -Path $ShellKey -Name "MUIVerb" -Value $MenuName
Set-ItemProperty -Path $ShellKey -Name "(default)" -Value $MenuName
New-Item -Path $CommandKey -Force | Out-Null
Set-ItemProperty -Path $CommandKey -Name "(default)" -Value $command

Write-Host "Installed context menu under:"
Write-Host "  $ShellKey"
Write-Host "Command:"
Write-Host "  $command"