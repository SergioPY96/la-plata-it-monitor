$ErrorActionPreference='Stop'
$projectRoot=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../..'))
$archive=Join-Path $projectRoot 'artifacts/la-plata-linux-phase11-20261125-r3.zip'
$temporaryParent=[IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\')
$temporaryRoot=Join-Path $temporaryParent ('phase11-zip-'+[guid]::NewGuid().ToString('N'))
$manifestHash='6d69e12c1bf7a3b4c37e1c3902d8d943023793a10a2886a9a2f06c0c6c7c1910'
$expectedHash='692c6466af72daa37fdf17830c9e9b4918b4049cc0b5f8acac6aa707ef3fdb9f'
if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $expectedHash) { throw 'ZIP checksum mismatch' }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip=[IO.Compression.ZipFile]::OpenRead($archive)
try {
    $total=0
    foreach ($entry in $zip.Entries) {
        if ($entry.FullName -notmatch '^[a-zA-Z0-9@_.+/-]+$' -or $entry.FullName.StartsWith('/') -or ($entry.FullName.Split('/') -contains '..')) { throw 'Unsafe ZIP path' }
        $total += $entry.Length
        if ($total -gt 67108864) { throw 'ZIP expansion limit' }
    }
    $count=$zip.Entries.Count
} finally { $zip.Dispose() }
try {
    [IO.Compression.ZipFile]::ExtractToDirectory($archive,$temporaryRoot)
    & node -e "const b=require(process.argv[1]+'/backend/scripts/build-monitoring-phase11.cjs'); const m=b.verify(process.argv[2],process.argv[3]); console.log(JSON.stringify({version:m.version,manifestFiles:m.files.length,sourceApproved:m.productionDeploymentApproved}));" $projectRoot $temporaryRoot $manifestHash
    if ($LASTEXITCODE -ne 0) { throw 'Extracted ZIP failed integrity verification' }
    [pscustomobject]@{Sha256=$expectedHash;Entries=$count;UncompressedBytes=$total;ManifestSha256=$manifestHash;Verified=$true} | ConvertTo-Json
} finally {
    $resolved=[IO.Path]::GetFullPath($temporaryRoot)
    if ([IO.Path]::GetDirectoryName($resolved) -ne $temporaryParent -or [IO.Path]::GetFileName($resolved) -notmatch '^phase11-zip-[a-f0-9]{32}$') { throw 'Unexpected cleanup path' }
    if (Test-Path -LiteralPath $resolved) { Remove-Item -LiteralPath $resolved -Recurse }
}
