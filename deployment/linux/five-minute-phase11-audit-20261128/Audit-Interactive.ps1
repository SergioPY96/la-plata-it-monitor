$ErrorActionPreference='Stop'
Set-Location 'C:\Proyectos\la-plata-it-monitor'
node (Join-Path $PSScriptRoot 'interactive.cjs')
Write-Host ('Codigo SSH/auditoria: '+$LASTEXITCODE)
Read-Host 'Enter para cerrar'
