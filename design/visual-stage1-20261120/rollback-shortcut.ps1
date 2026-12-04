$ErrorActionPreference='Stop'
$before=Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot 'delivery\SHORTCUT-BEFORE.json') | ConvertFrom-Json
$backup=Join-Path $PSScriptRoot 'delivery\rollback\La Plata IT Monitor.previous.lnk'
if((Get-FileHash -LiteralPath $backup -Algorithm SHA256).Hash -ne $before.ShortcutSha256){throw 'Shortcut backup mismatch'}
if((Get-FileHash -LiteralPath $before.Target -Algorithm SHA256).Hash -ne $before.PreviousSha256){throw 'Previous client checksum mismatch'}
Copy-Item -LiteralPath $backup -Destination $before.Link -Force
$shell=New-Object -ComObject WScript.Shell
if($shell.CreateShortcut($before.Link).TargetPath -ne $before.Target){throw 'Rollback verification failed'}
[pscustomobject]@{At=[DateTime]::UtcNow.ToString('o');RolledBack=$true;Target=$before.Target} | ConvertTo-Json | Set-Content -Encoding UTF8 -LiteralPath (Join-Path $PSScriptRoot 'SHORTCUT-ROLLBACK.json')
