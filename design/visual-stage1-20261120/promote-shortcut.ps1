$ErrorActionPreference='Stop'
$stageDir=$PSScriptRoot
$projectDir=Split-Path (Split-Path $stageDir -Parent) -Parent
$before=Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $stageDir 'delivery\SHORTCUT-BEFORE.json') | ConvertFrom-Json
$validation=Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $stageDir 'DEPLOYMENT-NATIVE-RESULTS.json') | ConvertFrom-Json
$candidate=Join-Path $projectDir 'artifacts\LaPlataITMonitor-visual-stage1-r1.exe'
$expected='BAC751AF380E9E7DBE7F9F38976C51F6C0EB4AB16633A7857DC899A5F1FFFD03'
if(-not ($validation.productionPolicy -and $validation.sessionRenewalViaDPAPI -and $validation.filtersPreserved -and $validation.offlineSnapshotRetained -and $validation.periodicRefresh30s)){throw 'Native validations missing'}
if($validation.errors.Count -or $validation.blocked.Count){throw 'Native validation errors'}
$tests=Get-Content -Raw -LiteralPath (Join-Path $stageDir 'deployment-client-tests.log')
if($tests -notmatch '# pass 195\b' -or $tests -notmatch '# fail 0\b' -or $tests -notmatch '# skipped 4\b'){throw 'Client test gate failed'}
if((Get-FileHash -LiteralPath $candidate -Algorithm SHA256).Hash -ne $expected){throw 'Candidate checksum mismatch'}
if((Get-FileHash -LiteralPath $before.Target -Algorithm SHA256).Hash -ne $before.PreviousSha256){throw 'Previous executable changed'}
if((Get-FileHash -LiteralPath $before.Link -Algorithm SHA256).Hash -ne $before.ShortcutSha256){throw 'Shortcut changed since review'}
$backup=Join-Path $stageDir 'delivery\rollback\La Plata IT Monitor.previous.lnk'
if((Get-FileHash -LiteralPath $backup -Algorithm SHA256).Hash -ne $before.ShortcutSha256){throw 'Shortcut backup mismatch'}
$pending=Join-Path (Split-Path $before.Link -Parent) 'La Plata IT Monitor.visual-stage1.pending.lnk'
if(Test-Path -LiteralPath $pending){throw 'Pending shortcut already exists'}
try {
 Copy-Item -LiteralPath $before.Link -Destination $pending
 $shell=New-Object -ComObject WScript.Shell
 $link=$shell.CreateShortcut($pending)
 $link.TargetPath=$candidate
 $link.WorkingDirectory=$projectDir
 $link.Description='La Plata IT Monitor - 6.5.42 visual-stage1-r1'
 $link.IconLocation=$candidate+',0'
 $link.Save()
 if($shell.CreateShortcut($pending).TargetPath -ne $candidate){throw 'Pending shortcut verification failed'}
 Copy-Item -LiteralPath $pending -Destination $before.Link -Force
 if($shell.CreateShortcut($before.Link).TargetPath -ne $candidate){throw 'Updated shortcut verification failed'}
 [pscustomobject]@{At=[DateTime]::UtcNow.ToString('o');Build='6.5.42-visual-stage1-r1';Link=$before.Link;Target=$candidate;Sha256=$expected;PreviousTarget=$before.Target;RollbackAvailable=$true;OpenedAndVerified=$false} | ConvertTo-Json | Set-Content -Encoding UTF8 -LiteralPath (Join-Path $stageDir 'SHORTCUT-UPDATED.json')
} catch {
 Copy-Item -LiteralPath $backup -Destination $before.Link -Force
 throw
} finally {
 if(Test-Path -LiteralPath $pending){Remove-Item -LiteralPath $pending -ErrorAction SilentlyContinue}
}
