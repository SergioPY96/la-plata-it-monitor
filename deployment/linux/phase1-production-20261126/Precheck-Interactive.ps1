$ErrorActionPreference='Stop'
node (Join-Path $PSScriptRoot 'precheck-interactive.cjs')
Write-Host ('Codigo SSH/precheck: '+$LASTEXITCODE)
Read-Host 'Enter para cerrar'
