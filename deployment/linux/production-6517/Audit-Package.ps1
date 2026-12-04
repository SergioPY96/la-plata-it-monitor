param([Parameter(Mandatory=$true)][string]$Zip,[ValidateSet('6.5.17','6.5.18')][string]$ExpectedStage='6.5.17')
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zipPath=(Resolve-Path -LiteralPath $Zip).Path
$sidecar=(Get-Content -LiteralPath ($zipPath+'.sha256') -Raw).Trim()
$expected=$sidecar.Split(' ')[0]
if($expected -notmatch '^[a-f0-9]{64}$' -or $sidecar -ne ($expected+'  '+[IO.Path]::GetFileName($zipPath))){throw 'Sidecar no valido'}
$actual=(Get-FileHash -LiteralPath $zipPath -Algorithm SHA256).Hash.ToLowerInvariant()
if($actual -ne $expected){throw 'SHA de ZIP distinto'}
$archive=[IO.Compression.ZipFile]::OpenRead($zipPath)
try {
 if($archive.Entries.Count -gt 5000){throw 'Demasiados archivos'}
 $entries=@{}
 foreach($entry in $archive.Entries){
  $name=$entry.FullName
  if($name -notmatch '^(manifest\.json|(release|linux)/[A-Za-z0-9_@.+/=-]+)$' -or $name -match '(^|/)\.\.?(/|$)' -or $entries.ContainsKey($name) -or (($entry.ExternalAttributes -shr 16) -band 61440) -eq 40960){throw 'Ruta duplicada, enlace o no permitida'}
  if($name -match '(^|/)(frontend|desktop|test|tests|fixtures|testing|\.bin|\.env([^/]*))(/|$)|\.(node|exe|dll|so|dylib|pem|key|pfx|p12|cmd|ps1|bat|dump|cms)$'){throw 'Contenido excluido'}
  $entries[$name]=$entry
 }
 if(!$entries.ContainsKey('manifest.json')){throw 'Falta manifiesto'}
 $reader=[IO.StreamReader]::new($entries['manifest.json'].Open())
 try {$manifest=$reader.ReadToEnd() | ConvertFrom-Json} finally {$reader.Dispose()}
 if($manifest.deliveryStage -ne $ExpectedStage -or $manifest.applicationStage -ne '6.5.16' -or $manifest.deploymentStage -ne $(if($ExpectedStage -eq '6.5.18'){'6.5.18'}else{'6.5.12'}) -or $manifest.installationApproved -ne $false -or $manifest.monitoringEnabled -ne $false -or $manifest.realPilotApproved -ne $false -or $manifest.nativeValidation -ne 'pending'){throw 'Metadatos no autorizados'}
 if($entries.Count -ne $manifest.files.Count+1){throw 'Inventario incompleto'}
 $seen=@{};$total=0L
 foreach($file in $manifest.files){
  if($seen.ContainsKey($file.file) -or !$entries.ContainsKey($file.file) -or $file.sha256 -notmatch '^[a-f0-9]{64}$'){throw 'Entrada no valida'}
  $seen[$file.file]=$true
  $entry=$entries[$file.file];$total+=$entry.Length
  if($total -gt 33554432){throw 'Tamano no revisado'}
  $stream=$entry.Open();$algorithm=[Security.Cryptography.SHA256]::Create()
  try {$digest=([BitConverter]::ToString($algorithm.ComputeHash($stream))).Replace('-','').ToLowerInvariant()} finally {$algorithm.Dispose();$stream.Dispose()}
  if($digest -ne $file.sha256){throw 'Contenido alterado'}
 }
 [pscustomobject]@{deliveryStage=$ExpectedStage;sha256=$actual;zipBytes=(Get-Item -LiteralPath $zipPath).Length;entries=$entries.Count;hashedPayloadFiles=$manifest.files.Count;uncompressedPayloadBytes=$total;integrityVerified=$true;exclusionsVerified=$true;installationApproved=$false;realPilotApproved=$false} | ConvertTo-Json
} finally {$archive.Dispose()}
