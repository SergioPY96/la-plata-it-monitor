$ErrorActionPreference='Stop'
$before=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'BEFORE.json') -Raw -Encoding UTF8|ConvertFrom-Json
$backup=Join-Path $PSScriptRoot 'rollback\previous-production.lnk'
if((Get-FileHash -LiteralPath $backup).Hash -ne $before.ShortcutSHA256){throw 'Shortcut backup checksum mismatch'}
if((Get-FileHash -LiteralPath $before.Executable).Hash -ne $before.ExecutableSHA256){throw 'Previous executable checksum mismatch'}
Copy-Item -LiteralPath $backup -Destination $before.Shortcut -Force
if((Get-FileHash -LiteralPath $before.Shortcut).Hash -ne $before.ShortcutSHA256){throw 'Shortcut restore verification failed'}
[pscustomobject]@{At=[DateTime]::UtcNow.ToString('o');Restored=$true;Executable=$before.Executable;DPAPIModified=$false}|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $PSScriptRoot 'ROLLED-BACK.json') -Encoding UTF8
