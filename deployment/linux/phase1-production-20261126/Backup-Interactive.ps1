$ErrorActionPreference='Stop'
node (Join-Path $PSScriptRoot 'backup-interactive.cjs')
Write-Host ('Codigo SSH/backup: '+$LASTEXITCODE)
Read-Host 'Enter para cerrar'
