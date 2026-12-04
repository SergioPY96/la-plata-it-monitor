$ErrorActionPreference='Stop'
$payload=[Convert]::ToBase64String([IO.File]::ReadAllBytes((Join-Path $PSScriptRoot 'audit-ubuntu.cjs')))
$remote="sudo -v && sudo -n node -e `"eval(Buffer.from('$payload','base64').toString())`""
Write-Host 'AUDITORIA DE SOLO LECTURA. SSH y sudo pueden solicitar su contraseña directamente; no se guarda.'
& ssh.exe -tt -o StrictHostKeyChecking=yes lpsupp@10.0.111.140 $remote
Write-Host ('Codigo SSH: '+$LASTEXITCODE)
Read-Host 'Enter para cerrar'
