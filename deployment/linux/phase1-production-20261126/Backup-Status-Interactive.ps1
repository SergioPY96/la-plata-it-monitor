$ErrorActionPreference='Stop'
node (Join-Path $PSScriptRoot 'backup-status-interactive.cjs')
Write-Host ('Codigo SSH/verificacion: '+$LASTEXITCODE)
Read-Host 'Enter para cerrar'
