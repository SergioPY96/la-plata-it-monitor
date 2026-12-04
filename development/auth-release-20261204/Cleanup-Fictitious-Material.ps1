$ErrorActionPreference='Stop'
$stage=$PSScriptRoot
$lab=Get-Content -LiteralPath (Join-Path $stage 'NATIVE-LAB.json') -Raw | ConvertFrom-Json
$target=[IO.Path]::GetFullPath($lab.directory)
$allowed=[IO.Path]::GetFullPath((Join-Path $env:LOCALAPPDATA 'Temp\laplata-auth-native-3D1DrE'))
if($target -ne $allowed -or -not (Test-Path -LiteralPath $target -PathType Container)){throw 'Unexpected temporary directory'}
$item=Get-Item -LiteralPath $target
if($item.Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Temporary directory is a reparse point'}
$runtime=Get-Content -LiteralPath (Join-Path $env:LOCALAPPDATA 'LaPlataMonitorLabs\updater019020-authrelease\runtime.json') -Raw | ConvertFrom-Json
if(Get-Process -Id $runtime.pid -ErrorAction SilentlyContinue){throw 'Shut down the isolated guest before key cleanup'}
if(Test-Path -LiteralPath 'Cert:\CurrentUser\Root\0052E10A27A2347CEBCC01122482ACE5E5D87C7B'){throw 'Temporary root certificate still installed'}
if(Test-Path -LiteralPath 'Cert:\CurrentUser\My\888022A68C57B65EDA7D5E6F0B0261DE61936833'){throw 'Temporary client certificate still installed'}
$removed=@()
foreach($name in @('tls-key.pem','server-key.pem','client-key.pem','recovery-key.pem','replay-fixture.tar')){
  $file=[IO.Path]::GetFullPath((Join-Path $target $name))
  if([IO.Path]::GetDirectoryName($file) -ne $target){throw 'Temporary file outside intended directory'}
  if(Test-Path -LiteralPath $file){
    $f=Get-Item -LiteralPath $file
    if($f.PSIsContainer -or ($f.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw 'Unexpected temporary file type'}
    $hash=(Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant()
    Remove-Item -LiteralPath $file
    $removed+=@{File=$name;SHA256=$hash;Absent= -not (Test-Path -LiteralPath $file)}
  }
}
$prod=Get-Content -LiteralPath (Join-Path $stage 'PRODUCTION-UNCHANGED.json') -Raw | ConvertFrom-Json
$exeHash=(Get-FileHash -LiteralPath $prod.Executable -Algorithm SHA256).Hash.ToLowerInvariant()
$lnkHash=(Get-FileHash -LiteralPath $prod.Shortcut -Algorithm SHA256).Hash.ToLowerInvariant()
if($exeHash -ne $prod.SHA256 -or $lnkHash -ne $prod.ShortcutSHA256){throw 'Production executable/shortcut changed'}
@{At=(Get-Date -Format o);OnlyFictitiousTemporaryFiles=$true;Files=$removed;GuestStopped=$true;TemporaryCertificatesAbsent=$true;ProductionExecutableUnchanged=$true;ProductionShortcutUnchanged=$true;ProductionDPAPIReadOrCopied=$false;ProductionContact=$false;HistoricalLabDisksPreserved=$true} | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $stage 'FINAL-CLEANUP.json') -Encoding UTF8
Write-Output 'Fictitious temporary key files removed; production executable and shortcut unchanged.'
