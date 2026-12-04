param(
 [string]$Bundle=(Join-Path $PSScriptRoot '../../artifacts/la-plata-linux-6510-final'),
 [string]$Zip=(Join-Path $PSScriptRoot '../../artifacts/la-plata-linux-6510.zip')
)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$bundleRoot=(Resolve-Path -LiteralPath $Bundle).Path.TrimEnd('\')
$zipPath=[IO.Path]::GetFullPath($Zip)
if(Test-Path -LiteralPath $zipPath){throw 'No sobrescribir archivo existente'}
if(Test-Path -LiteralPath ($zipPath+'.sha256')){throw 'No sobrescribir SHA existente'}
$delivery=Get-Content -LiteralPath (Join-Path $bundleRoot 'manifest.json') -Raw | ConvertFrom-Json
$verifier=switch($delivery.deploymentStage){'6.5.10' {'linux/production-6510/verify.cjs'} '6.5.12' {'linux/production-6512/verify.cjs'} '6.5.18' {'linux/production-6518/verify.cjs'} default {throw 'Perfil de paquete no admitido'}}
& node (Join-Path $bundleRoot $verifier) $bundleRoot
if($LASTEXITCODE -ne 0){throw 'Bundle no valido'}
$archive=[IO.Compression.ZipFile]::Open($zipPath,[IO.Compression.ZipArchiveMode]::Create)
try {
 foreach($file in (Get-ChildItem -LiteralPath $bundleRoot -Recurse -File)){
  if(($file.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0){throw 'No se admiten enlaces'}
  $relative=$file.FullName.Substring($bundleRoot.Length+1).Replace('\','/')
  if($relative -match '(^/|^[A-Za-z]:|(^|/)\.\.(/|$))'){throw 'Ruta no permitida'}
  [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$file.FullName,$relative,[IO.Compression.CompressionLevel]::Optimal)
 }
} finally { $archive.Dispose() }
$check=[IO.Compression.ZipFile]::OpenRead($zipPath)
try {
 $names=@($check.Entries | ForEach-Object {$_.FullName})
 if(@($names | Where-Object {$_ -match '(^/|^[A-Za-z]:|\\|(^|/)\.\.(/|$))'}).Count){throw 'Rutas no portables en ZIP'}
 if(@($names | Group-Object | Where-Object {$_.Count -gt 1}).Count){throw 'ZIP duplicado'}
 $manifest=Get-Content -LiteralPath (Join-Path $bundleRoot 'manifest.json') -Raw | ConvertFrom-Json
 if($names.Count -ne $manifest.files.Count+1){throw 'ZIP incompleto'}
} finally { $check.Dispose() }
$hash=(Get-FileHash -LiteralPath $zipPath -Algorithm SHA256).Hash.ToLowerInvariant()
[IO.File]::WriteAllText(($zipPath+'.sha256'),($hash+'  '+[IO.Path]::GetFileName($zipPath)+"`n"),[Text.UTF8Encoding]::new($false))
[pscustomobject]@{Zip=$zipPath;Sha256=$hash;Bytes=(Get-Item -LiteralPath $zipPath).Length} | ConvertTo-Json