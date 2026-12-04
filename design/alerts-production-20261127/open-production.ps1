$ErrorActionPreference='Stop'
$before=Get-Content (Join-Path $PSScriptRoot 'BEFORE.json') -Raw | ConvertFrom-Json
$build=Get-Content (Join-Path $PSScriptRoot 'BUILD.json') -Raw | ConvertFrom-Json
$test=Get-Content (Join-Path $PSScriptRoot 'SHORTCUT-VALIDATION.json') -Raw | ConvertFrom-Json
$exe=[IO.Path]::GetFullPath($build.executable)
if($test.sha256 -ne $build.sha256 -or !$test.renewalValidated -or !$test.savedDiagnosticsPreserved -or !$test.DPAPIUnchanged){throw 'Shortcut validation missing'}
$shell=New-Object -ComObject WScript.Shell
if($shell.CreateShortcut($before.Shortcut).TargetPath -ne $exe -or (Get-FileHash -LiteralPath $exe).Hash -ne $build.sha256){throw 'Shortcut/executable mismatch'}
if(Get-CimInstance Win32_Process | Where-Object {$_.ExecutablePath -eq $exe}){throw 'Validation process still running'}
Remove-Item Env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS -ErrorAction SilentlyContinue
Remove-Item Env:WEBVIEW2_USER_DATA_FOLDER -ErrorAction SilentlyContinue
Start-Process -FilePath $before.Shortcut
$deadline=[DateTime]::UtcNow.AddSeconds(30)
do {Start-Sleep -Milliseconds 250;$app=Get-Process | Where-Object {$_.Path -eq $exe -and $_.MainWindowHandle -ne 0}} until($app -or [DateTime]::UtcNow -gt $deadline)
if(!$app){& (Join-Path $PSScriptRoot 'rollback.ps1');throw 'Production window failed to open'}
foreach($entry in $before.DPAPI){if((Get-FileHash -LiteralPath (Join-Path $env:LOCALAPPDATA ('com.laplata.itmonitor\administration\'+$entry.Name))).Hash -ne $entry.SHA256){throw 'Authorization file changed'}}
if((Get-FileHash -LiteralPath $before.Executable).Hash -ne $before.ExecutableSHA256){throw 'Previous executable changed'}
[pscustomobject]@{At=[DateTime]::UtcNow.ToString('o');Build=$build.build;Shortcut=$before.Shortcut;Executable=$exe;SHA256=$build.sha256;ProcessId=$app.Id;WindowTitle=$app.MainWindowTitle;NormalLaunch=$true;DebugArguments=$false;DPAPIUnchanged=$true;PreviousExecutableRetained=$true} | ConvertTo-Json | Set-Content (Join-Path $PSScriptRoot 'FINAL-STATE.json') -Encoding UTF8
Get-Content (Join-Path $PSScriptRoot 'FINAL-STATE.json')
