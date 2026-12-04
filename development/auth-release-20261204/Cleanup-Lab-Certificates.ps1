$ErrorActionPreference = 'Stop'
$stagePath = Split-Path -Parent $MyInvocation.MyCommand.Path
$labPki = Get-Content -LiteralPath (Join-Path $stagePath 'NATIVE-LAB.json') -Raw | ConvertFrom-Json
$nativeResult = Get-Content -LiteralPath (Join-Path $stagePath 'WINDOWS-NATIVE-RESULT.json') -Raw | ConvertFrom-Json
$guiResult = Get-Content -LiteralPath (Join-Path $stagePath 'TAURI-UBUNTU-RESULT.json') -Raw | ConvertFrom-Json
$currentCandidate = Get-Content -LiteralPath (Join-Path $stagePath 'CURRENT-CANDIDATE.json') -Raw | ConvertFrom-Json
if ($nativeResult.failed -ne 0 -or $nativeResult.passed -ne 13 -or $guiResult.failed -ne 0 -or $guiResult.passed -ne 6 -or $guiResult.packageManifestSha256 -ne $currentCandidate.manifestSha256) { throw 'Las pruebas nativas no estan completas' }
$hashProvider = [Security.Cryptography.SHA256]::Create()
try {
    $labClientPath = 'Cert:\CurrentUser\My\' + $labPki.clientThumbprint
    if (Test-Path -LiteralPath $labClientPath) {
        $labClient = Get-Item -LiteralPath $labClientPath
        $actualClientSha = ([BitConverter]::ToString($hashProvider.ComputeHash($labClient.RawData))).Replace('-', '').ToLowerInvariant()
        if ($actualClientSha -ne $labPki.clientCertificateSha256) { throw 'El certificado cliente no coincide con el laboratorio' }
        Remove-Item -LiteralPath $labClientPath -DeleteKey
    }
    $labRootPath = 'Cert:\CurrentUser\Root\' + $labPki.thumbprint
    if (Test-Path -LiteralPath $labRootPath) {
        $labRoot = Get-Item -LiteralPath $labRootPath
        $actualRootSha = ([BitConverter]::ToString($hashProvider.ComputeHash($labRoot.RawData))).Replace('-', '').ToLowerInvariant()
        if ($actualRootSha -ne $labPki.certificateSha256 -or $labRoot.Subject -notlike '*LaPlataNativeCandidateLab*') { throw 'La CA no coincide con el laboratorio' }
        Remove-Item -LiteralPath $labRootPath
    }
    [ordered]@{ At = [DateTimeOffset]::Now.ToString('o'); RootSha256 = $labPki.certificateSha256; ClientSha256 = $labPki.clientCertificateSha256; RootRemoved = -not (Test-Path -LiteralPath $labRootPath); ClientRemoved = -not (Test-Path -LiteralPath $labClientPath); ClientPrivateKeyRemovalRequested = $true; ProductionCertificatesTargeted = $false; ProductionDPAPITargeted = $false } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $stagePath 'CERTIFICATE-CLEANUP.json') -Encoding UTF8
    Write-Output 'Certificados temporales retirados; no se modificaron certificados ni DPAPI de produccion.'
} finally { $hashProvider.Dispose() }
