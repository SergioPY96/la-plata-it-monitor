$ErrorActionPreference = 'Stop'
$output = Join-Path $PSScriptRoot 'REMOTE-PREFLIGHT.txt'
Write-Host 'Auditoria de solo lectura. Ingrese la contrasena solo cuando SSH o sudo la soliciten.'
Write-Host 'No se instalaran archivos ni se detendran servicios.'
$remote = 'printf "AUDIT_BEGIN=6542\n"; uname -sr; node --version; systemctl is-active la-plata-it-monitor-pilot.service; systemctl is-enabled la-plata-it-monitor-pilot.service; sudo -v && sudo -n cat /opt/la-plata-it-monitor-pilot/deployment.json; printf "\nAUDIT_END=6542\n"'
& ssh.exe -tt -o StrictHostKeyChecking=yes -o ConnectTimeout=10 lpsupp@10.0.111.140 $remote 2>&1 | Tee-Object -FilePath $output
$sshResult = $LASTEXITCODE
Write-Host "Codigo SSH: $sshResult"
Read-Host 'Enter para cerrar'
exit $sshResult
