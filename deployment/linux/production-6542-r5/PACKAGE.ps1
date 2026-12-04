$ErrorActionPreference = 'Stop'
$project = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\..'))
$package = Join-Path $project 'artifacts\la-plata-linux-6542-r5'
$archive = Join-Path $project 'artifacts\la-plata-linux-6542-r5-final.zip'
if ((Test-Path -LiteralPath $archive) -or (Test-Path -LiteralPath ($archive + '.sha256'))) { throw 'Fresh archive output required.' }
& node (Join-Path $PSScriptRoot 'audit.cjs') $package
if ($LASTEXITCODE -ne 0) { throw 'Audit failed.' }
$items = @(Get-ChildItem -LiteralPath $package -Force | Select-Object -ExpandProperty Name)
& tar.exe -a -c -f $archive -C $package @items
if ($LASTEXITCODE -ne 0) { throw 'ZIP creation failed.' }
Add-Type -AssemblyName System.IO.Compression.FileSystem
$expected = @{}
Get-ChildItem -LiteralPath $package -Recurse -File | ForEach-Object {
    $name = $_.FullName.Substring($package.Length + 1).Replace('\', '/')
    $expected[$name] = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
}
$zip = [IO.Compression.ZipFile]::OpenRead($archive)
$sha = [Security.Cryptography.SHA256]::Create()
$seen = New-Object 'System.Collections.Generic.HashSet[string]'
try {
    foreach ($entry in $zip.Entries) {
        if ($entry.FullName.EndsWith('/')) { continue }
        $name = $entry.FullName.Replace('\', '/')
        if (-not $expected.ContainsKey($name) -or -not $seen.Add($name)) { throw 'Unexpected/duplicate ZIP entry.' }
        $stream = $entry.Open()
        try { $actual = ([BitConverter]::ToString($sha.ComputeHash($stream))).Replace('-', '').ToLowerInvariant() }
        finally { $stream.Dispose() }
        if ($actual -ne $expected[$name]) { throw 'ZIP checksum mismatch.' }
    }
    if ($seen.Count -ne $expected.Count) { throw 'ZIP file count mismatch.' }
} finally { $sha.Dispose(); $zip.Dispose() }
$digest = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant()
[IO.File]::WriteAllText($archive + '.sha256', $digest + '  ' + [IO.Path]::GetFileName($archive) + [Environment]::NewLine, [Text.Encoding]::ASCII)
[pscustomobject]@{ Archive = $archive; SHA256 = $digest; FilesVerified = $seen.Count; ProductionModified = $false } | ConvertTo-Json -Compress
