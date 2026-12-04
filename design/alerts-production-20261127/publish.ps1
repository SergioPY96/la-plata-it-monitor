$ErrorActionPreference='Stop'
$root='C:\Proyectos\la-plata-it-monitor'
$before=Get-Content (Join-Path $PSScriptRoot 'BEFORE.json') -Raw | ConvertFrom-Json
$build=Get-Content (Join-Path $PSScriptRoot 'BUILD.json') -Raw | ConvertFrom-Json
$validation=Get-Content (Join-Path $PSScriptRoot 'CANDIDATE-VALIDATION.json') -Raw | ConvertFrom-Json
$manifest=Get-Content (Join-Path $PSScriptRoot 'SOURCE-MANIFEST.json') -Raw | ConvertFrom-Json
$exe=[IO.Path]::GetFullPath($build.executable)
if($validation.build -ne $build.build -or $validation.sha256 -ne $build.sha256){throw 'Candidate evidence mismatch'}
foreach($flag in @('productionIdentity','productionProfileUsed','backendPreferencePreserved','DPAPIUnchanged','adminPermissionsValidated','renewalValidated','selectionAndFiltersPreserved','savedDiagnosticsPreserved','noAdditionalDiagnoses','alertsRedesignValidated','alertsFiltersPreserved','alertsOfflineValidated','alertsRefreshValidated','signalEvidenceValidated','cleanupComplete')){if($validation.$flag -ne $true){throw "Missing validation: $flag"}}
if(([DateTime]::UtcNow-[DateTime]::Parse($validation.at).ToUniversalTime()).TotalMinutes -gt 30){throw 'Candidate evidence expired'}
if($validation.errors.Count -or $validation.blocked.Count -or $validation.dvrs -ne 63 -or $validation.branches -ne 65){throw 'Candidate validation incomplete'}
if((Get-FileHash -LiteralPath $exe).Hash -ne $build.sha256){throw 'Candidate checksum mismatch'}
foreach($file in $manifest.files){if((Get-FileHash -LiteralPath (Join-Path $root $file.file)).Hash -ne $file.sha256){throw "Source changed: $($file.file)"}}
if((Get-FileHash -LiteralPath $before.Shortcut).Hash -ne $before.ShortcutSHA256){throw 'Production shortcut changed since backup'}
if((Get-FileHash -LiteralPath $before.Executable).Hash -ne $before.ExecutableSHA256){throw 'Previous executable mismatch'}
if((Get-FileHash -LiteralPath (Join-Path $PSScriptRoot 'rollback\previous-production.exe')).Hash -ne $before.ExecutableSHA256){throw 'Executable backup mismatch'}
if((Get-FileHash -LiteralPath (Join-Path $PSScriptRoot 'rollback\previous-production.lnk')).Hash -ne $before.ShortcutSHA256){throw 'Shortcut backup mismatch'}
foreach($entry in $before.DPAPI){if((Get-FileHash -LiteralPath (Join-Path $env:LOCALAPPDATA ('com.laplata.itmonitor\administration\'+$entry.Name))).Hash -ne $entry.SHA256){throw 'Authorization metadata changed'}}
$clientLog=Get-Content (Join-Path $PSScriptRoot 'client-full.log') -Raw
if($clientLog -notmatch '# pass 251\s' -or $clientLog -notmatch '# fail 0\s'){throw 'Client suite not approved'}
$rustLog=Get-Content (Join-Path $PSScriptRoot 'rust-tests.log') -Raw
if($rustLog -notmatch '6 passed; 0 failed'){throw 'Native suite not approved'}
if(Get-CimInstance Win32_Process | Where-Object {$_.ExecutablePath -eq $exe}){throw 'Candidate is still running'}
$prepared=Join-Path $PSScriptRoot 'prepared-production.lnk'
Copy-Item -LiteralPath $before.Shortcut -Destination $prepared -Force
$shell=New-Object -ComObject WScript.Shell
$link=$shell.CreateShortcut($prepared)
$link.TargetPath=$exe
$link.WorkingDirectory=$before.WorkingDirectory
$link.Arguments=''
$link.IconLocation=$exe+',0'
$link.Description='La Plata IT Monitor - '+$build.build
$link.Save()
if($shell.CreateShortcut($prepared).TargetPath -ne $exe){throw 'Prepared shortcut mismatch'}
try {
    Copy-Item -LiteralPath $prepared -Destination $before.Shortcut -Force
    if($shell.CreateShortcut($before.Shortcut).TargetPath -ne $exe){throw 'Published shortcut mismatch'}
    [pscustomobject]@{At=[DateTime]::UtcNow.ToString('o');Build=$build.build;Shortcut=$before.Shortcut;Target=$exe;SHA256=$build.sha256;ShortcutSHA256=(Get-FileHash -LiteralPath $before.Shortcut).Hash;PreviousRetained=$true;DPAPIModified=$false} | ConvertTo-Json | Set-Content (Join-Path $PSScriptRoot 'SHORTCUT-UPDATED.json') -Encoding UTF8
    Write-Output 'Existing production shortcut updated; previous version retained.'
} catch { & (Join-Path $PSScriptRoot 'rollback.ps1'); throw }
