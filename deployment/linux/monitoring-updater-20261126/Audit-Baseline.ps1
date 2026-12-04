$ErrorActionPreference='Stop'
node (Join-Path $PSScriptRoot 'audit-baseline.cjs')
Write-Host ('Codigo SSH/auditoria: '+$LASTEXITCODE)
Read-Host 'Enter para cerrar'
