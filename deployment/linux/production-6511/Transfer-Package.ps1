param([switch]$Transfer,[string]$KnownHostsPath=(Join-Path $env:TEMP 'laplata-653-known-hosts'))
$ErrorActionPreference='Stop'
$project=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../..'))
$zip=Join-Path $project 'artifacts/la-plata-linux-6510.zip'
$shaFile=$zip+'.sha256'
$expected='e3121dde2ad245aee922a9c817c2fb1b08e4863683b159839cf70ef7930d16b2'
if(!(Test-Path -LiteralPath $zip) -or !(Test-Path -LiteralPath $shaFile)){throw 'Falta el paquete o su SHA'}
if((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $expected){throw 'El ZIP no corresponde al aprobado en 6.5.10'}
if((Get-Content -LiteralPath $shaFile -Raw).Trim() -ne ($expected+'  la-plata-linux-6510.zip')){throw 'SHA externo inesperado'}
if(!$Transfer){
 [pscustomobject]@{LocalSha256Verified=$true;Sha256=$expected;Destination='lpsupp@10.0.111.140:/home/lpsupp/la-plata-monitor-staging-6511/';Transferred=$false;InstallationApproved=$false} | ConvertTo-Json
 return
}
if(!(Test-Path -LiteralPath $KnownHostsPath)){throw 'Falta known_hosts previamente verificado; no aceptar una clave automaticamente'}
$fingerprint=@(& ssh-keygen.exe -lf $KnownHostsPath -E sha256)
if($LASTEXITCODE -ne 0 -or $fingerprint.Count -ne 1 -or $fingerprint[0] -notmatch 'SHA256:gMI6Vkuk\+oNwckZivmmUTmjWLSjb1ate9pLcos/Py0A(?:\s|$)'){throw 'Huella SSH no coincide con la verificada'}
$sshOptions=@('-o','StrictHostKeyChecking=yes','-o',('UserKnownHostsFile='+$KnownHostsPath),'-o','GlobalKnownHostsFile=NUL','-o','KexAlgorithms=curve25519-sha256','-o','HostKeyAlgorithms=ssh-ed25519','-o','ConnectTimeout=10','-o','NumberOfPasswordPrompts=1')
Write-Host 'Solo transferencia. Introduzca la contrasena unicamente en los prompts de OpenSSH; no se guarda.'
# Crea un unico directorio nuevo privado. Si existe o es enlace, aborta sin limpiarlo.
& ssh.exe @sshOptions lpsupp@10.0.111.140 'test -d /home/lpsupp && command -v sha256sum >/dev/null && command -v unzip >/dev/null && test ! -e /home/lpsupp/la-plata-monitor-staging-6511 && test ! -L /home/lpsupp/la-plata-monitor-staging-6511 && (umask 077; mkdir /home/lpsupp/la-plata-monitor-staging-6511)'
if($LASTEXITCODE -ne 0){throw 'No se preparo staging: revisar herramientas, permisos o destino ya existente; no se sobrescribe'}
& scp.exe @sshOptions $zip $shaFile 'lpsupp@10.0.111.140:/home/lpsupp/la-plata-monitor-staging-6511/'
if($LASTEXITCODE -ne 0){throw 'Transferencia incompleta. Conservar staging para revision; no instalar ni reintentar sobrescribiendo'}
# Coteja el ZIP contra la huella fija y tambien contra el archivo SHA transferido.
$verifyCommand='cd /home/lpsupp/la-plata-monitor-staging-6511 && printf '+[char]39+$expected+'  la-plata-linux-6510.zip\n'+[char]39+' | sha256sum --check - && sha256sum --check la-plata-linux-6510.zip.sha256'
& ssh.exe @sshOptions lpsupp@10.0.111.140 $verifyCommand
if($LASTEXITCODE -ne 0){throw 'No se confirmo integridad remota. No extraer ni instalar'}
Write-Host 'ZIP y SHA transferidos y comprobados. No se extrajo el paquete ni se instalo/inicio ningun servicio.'