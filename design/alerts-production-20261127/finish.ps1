$ErrorActionPreference='Stop'
try {
    & (Join-Path $PSScriptRoot 'open-production.ps1')
} catch {
    $failure=$_
    $build=Get-Content (Join-Path $PSScriptRoot 'BUILD.json') -Raw | ConvertFrom-Json
    $target=[IO.Path]::GetFullPath($build.executable)
    Get-Process | Where-Object {$_.Path -eq $target} | ForEach-Object {
        if($_.MainWindowHandle -ne 0){$null=$_.CloseMainWindow()}
    }
    & (Join-Path $PSScriptRoot 'rollback.ps1')
    $before=Get-Content (Join-Path $PSScriptRoot 'BEFORE.json') -Raw | ConvertFrom-Json
    Start-Process -FilePath $before.Shortcut
    throw $failure
}
