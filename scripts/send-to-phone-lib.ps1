function Get-InvolvexInternetShortcutUrl {
  param([string]$FilePath)
  if ([System.IO.Path]::GetExtension($FilePath).ToLowerInvariant() -ne ".url") {
    return $null
  }
  foreach ($line in Get-Content -LiteralPath $FilePath -ErrorAction Stop) {
    if ($line -match '^\s*URL=(.+)\s*$') {
      return $Matches[1].Trim()
    }
  }
  return $null
}

function Test-InvolvexAllowedHttpUrl {
  param([string]$Url)
  if ([string]::IsNullOrWhiteSpace($Url)) { return $false }
  try {
    $uri = [Uri]$Url
  }
  catch {
    return $false
  }
  if ($uri.Scheme -ne "http" -and $uri.Scheme -ne "https") { return $false }
  if ($uri.UserInfo) { return $false }
  return $true
}

function Invoke-InvolvexControl {
  param(
    [string]$ControlBase,
    [string]$RelativePath,
    [string]$Body
  )
  $uri = "$ControlBase$RelativePath"
  try {
    $response = Invoke-WebRequest -Uri $uri -Method Post -Body $Body -ContentType "text/plain; charset=utf-8" -UseBasicParsing
    if ($response.StatusCode -ge 400) {
      Write-Error "involvex Sync control API returned $($response.StatusCode): $($response.Content)"
    }
  }
  catch [System.Net.WebException] {
    $ex = $_.Exception
    if ($ex.Response -and $ex.Response.StatusCode.value__ -ge 400) {
      $reader = New-Object System.IO.StreamReader($ex.Response.GetResponseStream())
      $body = $reader.ReadToEnd()
      Write-Error "involvex Sync control API error: $body"
    }
    throw
  }
}