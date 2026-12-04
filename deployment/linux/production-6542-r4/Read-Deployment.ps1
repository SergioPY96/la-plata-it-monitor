$ErrorActionPreference = 'Stop'
Write-Host 'Consulta de solo lectura. SSH y sudo pueden solicitar contrasena.'
& ssh.exe -tt -o StrictHostKeyChecking=yes -o ConnectTimeout=10 lpsupp@10.0.111.140 'sudo cat /opt/la-plata-it-monitor-pilot/deployment.json'
$result = $LASTEXITCODE
Write-Host "Codigo SSH: $result"
Read-Host 'Copie el JSON de hashes y luego Enter para cerrar'
exit $result
