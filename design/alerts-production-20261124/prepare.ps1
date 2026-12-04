$ErrorActionPreference='Stop'
$root='C:\Proyectos\la-plata-it-monitor'
$shortcut=Join-Path ([Environment]::GetFolderPath('Desktop')) 'La Plata IT Monitor.lnk'
$shell=New-Object -ComObject WScript.Shell
$link=$shell.CreateShortcut($shortcut)
$old=Get-Content (Join-Path $root 'design\visual-production-20261124\BUILD.json') -Raw | ConvertFrom-Json
$expected=[IO.Path]::GetFullPath($old.executable)
if($old.build -ne '6.5.42-visual-20261124-r3' -or $link.TargetPath -ne $expected){throw 'Unexpected installed build/shortcut'}
if((Get-FileHash -LiteralPath $expected).Hash -ne $old.sha256){throw 'Installed r3 checksum mismatch'}
if($link.Arguments){throw 'Unexpected shortcut arguments; preserve and review before deployment'}
$grants=@(Get-ChildItem -LiteralPath (Join-Path $env:LOCALAPPDATA 'com.laplata.itmonitor\administration') -Filter '*.dpapi' -File | ForEach-Object {[pscustomobject]@{Name=$_.Name;Length=$_.Length;SHA256=(Get-FileHash -LiteralPath $_.FullName).Hash}})
if($grants.Count -lt 2){throw 'Production authorization files unavailable'}
$before=[pscustomobject]@{At=[DateTime]::UtcNow.ToString('o');Build=$old.build;Shortcut=$shortcut;ShortcutSHA256=(Get-FileHash -LiteralPath $shortcut).Hash;Executable=$expected;ExecutableSHA256=$old.sha256;Arguments=$link.Arguments;WorkingDirectory=$link.WorkingDirectory;Identity='com.laplata.itmonitor';DPAPI=$grants}
$before|ConvertTo-Json -Depth 5|Set-Content (Join-Path $PSScriptRoot 'BEFORE.json') -Encoding UTF8
Copy-Item -LiteralPath $expected -Destination (Join-Path $PSScriptRoot 'rollback\previous-production.exe')
Copy-Item -LiteralPath $shortcut -Destination (Join-Path $PSScriptRoot 'rollback\previous-production.lnk')
if((Get-FileHash (Join-Path $PSScriptRoot 'rollback\previous-production.exe')).Hash -ne $old.sha256){throw 'Executable backup verification failed'}
if((Get-FileHash (Join-Path $PSScriptRoot 'rollback\previous-production.lnk')).Hash -ne $before.ShortcutSHA256){throw 'Shortcut backup verification failed'}
Write-Output ('r3 verified and backed up: '+$expected)
