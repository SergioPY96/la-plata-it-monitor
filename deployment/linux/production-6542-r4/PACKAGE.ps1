param(
    [string]$PackageDirectory = 'C:\Proyectos\la-plata-it-monitor\artifacts\la-plata-linux-6542-compatible-r4-ready',
    [string]$Archive = 'C:\Proyectos\la-plata-it-monitor\artifacts\la-plata-linux-6542-compatible-r4b.zip'
)
$ErrorActionPreference = 'Stop'
$project = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\..'))
$package = [System.IO.Path]::GetFullPath($PackageDirectory)
$archivePath = [System.IO.Path]::GetFullPath($Archive)
$artifactRoot = [System.IO.Path]::GetFullPath((Join-Path $project 'artifacts'))
if (-not $package.StartsWith($artifactRoot + '\', [StringComparison]::OrdinalIgnoreCase) -or
    -not $archivePath.StartsWith($artifactRoot + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Package/archive path must remain under this project artifacts directory.' }
if (-not (Test-Path -LiteralPath $package -PathType Container) -or (Test-Path -LiteralPath $archivePath) -or (Test-Path -LiteralPath ($archivePath + '.sha256'))) { throw 'Package must exist and archive outputs must be new.' }

& node (Join-Path $project 'deployment\linux\production-6542-r4\verify.cjs') $package
if ($LASTEXITCODE -ne 0) { throw 'Package verification failed; no archive produced.' }

Add-Type -AssemblyName System.IO.Compression.FileSystem
$items = @(Get-ChildItem -LiteralPath $package -Force | Select-Object -ExpandProperty Name)
& tar.exe -a -c -f $archivePath -C $package @items
if ($LASTEXITCODE -ne 0) { throw 'ZIP creation failed.' }
$zip = [System.IO.Compression.ZipFile]::OpenRead($archivePath)
try {
    $expected = @{}
    Get-ChildItem -LiteralPath $package -File -Recurse | ForEach-Object {
        $relative = $_.FullName.Substring($package.TrimEnd('\').Length + 1).Replace('\', '/')
        $expected[$relative] = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    }
    $fileEntries = @($zip.Entries | Where-Object { -not $_.FullName.EndsWith('/') })
    if ($fileEntries.Count -ne $expected.Count) { throw 'Archive entry count mismatch.' }
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        foreach ($entry in $fileEntries) {
            $entryName = $entry.FullName.Replace('\', '/').TrimStart([char[]]@('.', '/'))
            if (-not $expected.ContainsKey($entryName)) { throw 'Unexpected archive path.' }
            $stream = $entry.Open()
            try { $actual = ([BitConverter]::ToString($sha.ComputeHash($stream))).Replace('-', '').ToLowerInvariant() }
            finally { $stream.Dispose() }
            if ($actual -ne $expected[$entryName]) { throw 'Archive content checksum mismatch.' }
        }
    } finally { $sha.Dispose() }
} finally { $zip.Dispose() }

$digest = (Get-FileHash -LiteralPath $archivePath -Algorithm SHA256).Hash.ToLowerInvariant()
[System.IO.File]::WriteAllText($archivePath + '.sha256', "$digest  $([System.IO.Path]::GetFileName($archivePath))`n", [System.Text.Encoding]::ASCII)
[pscustomobject]@{ Archive = $archivePath; SHA256 = $digest; FilesVerified = $expected.Count; ProductionModified = $false } | ConvertTo-Json -Compress
