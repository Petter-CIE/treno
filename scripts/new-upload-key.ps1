# Creates a new Google Play upload key on this Windows computer. Nothing is sent anywhere.
# ASCII only on purpose: Windows PowerShell 5.1 misreads other characters.
& {
  $ErrorActionPreference = 'Stop'
  $dir = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'varde-klic'
  if (Test-Path $dir) { Write-Host "Slozka $dir uz existuje, nic jsem nezmenil." -ForegroundColor Yellow; return }

  $bytes = New-Object byte[] 24
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($bytes)
  $password = -join ($bytes | ForEach-Object { $_.ToString('x2') })

  $cert = New-SelfSignedCertificate -Type Custom -Subject 'CN=Varde Fitness, O=CIE AS, C=NO' `
    -FriendlyName 'varde-upload' -KeyAlgorithm RSA -KeyLength 2048 -HashAlgorithm SHA256 `
    -KeyExportPolicy Exportable -KeyUsage DigitalSignature -NotAfter (Get-Date).AddYears(30) `
    -CertStoreLocation 'Cert:\CurrentUser\My'
  try {
    $pfx = $cert.Export('Pfx', $password)
    $pem = "-----BEGIN CERTIFICATE-----`n" +
      ([Convert]::ToBase64String($cert.RawData, 'InsertLineBreaks') -replace "`r", '') +
      "`n-----END CERTIFICATE-----`n"
    New-Item -ItemType Directory $dir | Out-Null
    [IO.File]::WriteAllBytes((Join-Path $dir 'upload.p12'), $pfx)
    [IO.File]::WriteAllText((Join-Path $dir 'upload_certificate.pem'), $pem)
    [IO.File]::WriteAllText((Join-Path $dir 'github-klic.txt'), [Convert]::ToBase64String($pfx))
    [IO.File]::WriteAllText((Join-Path $dir 'github-heslo.txt'), $password)
  } finally {
    # the key lives in the folder only, not in the Windows certificate store
    Remove-Item ("Cert:\CurrentUser\My\" + $cert.Thumbprint) -DeleteKey
  }
  Write-Host "Hotovo. Klic je ve slozce $dir" -ForegroundColor Green
  if (-not $env:CI) { Invoke-Item $dir }
}
