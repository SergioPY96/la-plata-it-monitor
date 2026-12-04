[CmdletBinding()]
param([Parameter(Mandatory)][uri]$BackendUrl)
$ErrorActionPreference='Stop'
if($BackendUrl.Scheme -ne 'https' -or $BackendUrl.UserInfo -or $BackendUrl.Query -or $BackendUrl.Fragment -or $BackendUrl.AbsolutePath -ne '/'){throw 'Indicar únicamente la URL HTTPS base, sin credenciales ni parámetros.'}
$secret=Read-Host 'Clave administrativa (no se imprime ni se guarda)' -AsSecureString
$pointer=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
try{
 $token=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
 try{$result=Invoke-RestMethod -Uri ([uri]::new($BackendUrl,'api/service/health')) -Headers @{Authorization='Bearer '+$token} -Method Get -TimeoutSec 20
  [pscustomobject]@{Service=$result.service;Ready=$result.ready;Scheduler=$result.scheduler_status}
 }catch{Write-Error 'Servicio no disponible o no preparado. Revisar TLS, autorización y logs protegidos; no se muestran errores remotos.'}
}finally{$token=$null;[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer);$secret.Dispose()}