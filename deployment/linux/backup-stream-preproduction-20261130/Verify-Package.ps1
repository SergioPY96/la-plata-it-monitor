$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$project = (Resolve-Path (Join-Path $PSScriptRoot '../../..')).Path
$archive = Join-Path $project 'artifacts/la-plata-linux-backup-stream-20261130-r4.zip'
$expected = 'e47b3f1bcf6a2a4aae6482971a04fa467a34eac446adde7c5d737a595ddddbbd'
$actual = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant()
if ($actual -ne $expected) { throw 'archive_checksum_mismatch' }
$zip = [IO.Compression.ZipFile]::OpenRead($archive)
function Entry-Hash($entry) {
    $stream = $entry.Open(); $sha = [Security.Cryptography.SHA256]::Create()
    try { return ([BitConverter]::ToString($sha.ComputeHash($stream))).Replace('-', '').ToLowerInvariant() }
    finally { $stream.Dispose(); $sha.Dispose() }
}
function Entry-Json($entry) {
    $reader = New-Object IO.StreamReader($entry.Open())
    try { return ($reader.ReadToEnd() | ConvertFrom-Json) } finally { $reader.Dispose() }
}
try {
    $entries = @{}
    foreach ($entry in $zip.Entries) {
        $name = $entry.FullName
        if ($name.EndsWith('/')) { continue }
        if ($name -match '(^/|\\|^[A-Za-z]:|(^|/)\.\.(/|$))' -or $entries.ContainsKey($name)) { throw 'unsafe_archive_path' }
        if ((($entry.ExternalAttributes -shr 16) -band 0xF000) -eq 0xA000) { throw 'archive_symlink' }
        $entries[$name] = $entry
    }
    $manifestHash = Entry-Hash $entries['MANIFEST.json']
    if ($manifestHash -ne '2b6bb98610aa3739515ff68f8e74cc04987baeb427ac4353fa7407622d2dce89') { throw 'manifest_checksum_mismatch' }
    $manifest = Entry-Json $entries['MANIFEST.json']
    $listed = @{'MANIFEST.json' = $true}
    foreach ($row in $manifest.files) {
        if ($listed.ContainsKey($row.file) -or -not $entries.ContainsKey($row.file)) { throw 'manifest_inventory_mismatch' }
        if ((Entry-Hash $entries[$row.file]) -ne $row.sha256) { throw 'payload_checksum_mismatch' }
        $listed[$row.file] = $true
    }
    if ($listed.Count -ne $entries.Count) { throw 'unlisted_archive_entry' }
    $casHash = Entry-Hash $entries['cas/MANIFEST.json']
    if ($casHash -ne $manifest.casManifestSha256) { throw 'nested_manifest_checksum_mismatch' }
    $cas = Entry-Json $entries['cas/MANIFEST.json']
    $nested = @{'cas/MANIFEST.json' = $true}
    foreach ($row in @($cas.files) + @($cas.support)) {
        $name = 'cas/' + $row.file
        if ($nested.ContainsKey($name) -or -not $entries.ContainsKey($name)) { throw 'nested_inventory_mismatch' }
        if ((Entry-Hash $entries[$name]) -ne $row.sha256) { throw 'nested_payload_checksum_mismatch' }
        $nested[$name] = $true
    }
    if (@($entries.Keys | Where-Object { $_.StartsWith('cas/') }).Count -ne $nested.Count) { throw 'unlisted_nested_entry' }
    $precheck = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'PRECHECK.json') | ConvertFrom-Json
    $migrations = @($cas.files | Where-Object { $_.file.StartsWith('release/database/migrations/') })
    if ($migrations.Count -ne 20 -or $precheck.data.migrations.Count -ne 20) { throw 'schema_020_required' }
    foreach ($row in $precheck.data.migrations) {
        $match = @($migrations | Where-Object { [IO.Path]::GetFileName($_.file) -eq $row.name -and $_.sha256 -eq $row.checksum })
        if ($match.Count -ne 1) { throw 'installed_migration_checksum_mismatch' }
    }
    if ($manifest.baselineReleaseSha256 -ne $precheck.releaseSha256 -or $manifest.baselineToolingHash -ne $precheck.deployment.toolingHash) { throw 'installed_baseline_mismatch' }
    $proof = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot '../backup-stream-validation-20261130/main-NATIVE-VERIFIED.json') | ConvertFrom-Json
    $proofAge = ([DateTimeOffset]::UtcNow - [DateTimeOffset]::Parse($proof.at)).TotalSeconds
    if (-not $proof.passed -or $proof.packageManifestSha256 -ne $manifestHash -or $proof.installerSha256 -ne (Entry-Hash $entries['backup-update.cjs'])) { throw 'native_proof_binding_mismatch' }
    [ordered]@{
        at = [DateTimeOffset]::UtcNow.ToString('o'); verified = $true
        version = $manifest.version; archiveSha256 = $actual; manifestSha256 = $manifestHash
        casManifestSha256 = $casHash; filesVerified = $entries.Count
        allEntriesListed = $true; nestedPayloadVerified = $true; safePaths = $true
        installedBaselineMatches = $true; migrationChecksumsMatched = 20; migrationsRequired = $false
        nativeProofBound = $true; nativeProofAgeSeconds = [Math]::Round($proofAge)
        nativeProofWithin24Hours = ($proofAge -ge 0 -and $proofAge -le 86400)
        productionModified = $false
    } | ConvertTo-Json -Depth 4 | Set-Content -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot 'PACKAGE-VERIFIED.json')
    Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'PACKAGE-VERIFIED.json')
} finally { $zip.Dispose() }
