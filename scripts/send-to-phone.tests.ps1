# Pester: Invoke-Pester -Path scripts/send-to-phone.tests.ps1 (Windows)
BeforeAll {
  . "$PSScriptRoot/send-to-phone-lib.ps1"
}

Describe "Get-InvolvexInternetShortcutUrl" {
  It "reads URL from a .url file" {
    $dir = Join-Path $env:TEMP "invx-send-test"
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $urlFile = Join-Path $dir "link.url"
    try {
      Set-Content -LiteralPath $urlFile -Value "[InternetShortcut]`nURL=https://example.com/page`n"
      Get-InvolvexInternetShortcutUrl -FilePath $urlFile | Should -Be "https://example.com/page"
    }
    finally {
      Remove-Item -LiteralPath $dir -Recurse -Force -ErrorAction SilentlyContinue
    }
  }
}

Describe "Test-InvolvexAllowedHttpUrl" {
  It "allows https without credentials" {
    Test-InvolvexAllowedHttpUrl -Url "https://example.com" | Should -Be $true
  }
  It "rejects javascript" {
    Test-InvolvexAllowedHttpUrl -Url "javascript:alert(1)" | Should -Be $false
  }
  It "rejects credentials in URL" {
    Test-InvolvexAllowedHttpUrl -Url "https://user:pass@evil.com" | Should -Be $false
  }
}