[CmdletBinding(SupportsShouldProcess=$true,ConfirmImpact='High')]
param(
 [ValidateSet('Plan','Install','Start','Stop','Restart','Uninstall','SwitchRelease','Status')][string]$Action='Plan',
 [Parameter(Mandatory)][string]$ServiceRoot,
 [string]$ReleaseRoot,[string]$NodePath,[string]$ConfigFile,[string]$LogRoot,
 [string]$WrapperSource,[ValidatePattern('^[A-Fa-f0-9]{64}$')][string]$ApprovedWrapperSha256,
 [string[]]$SecretFiles=@(),[switch]$Apply
)
$ErrorActionPreference='Stop'
Import-Module (Join-Path $PSScriptRoot 'ServiceTools.psm1') -Force
function Write-JsonFile($File,$Value){[IO.File]::WriteAllText($File,($Value | ConvertTo-Json -Depth 5),[Text.UTF8Encoding]::new($false))}
function Invoke-Wrapper([string]$Command){$null=& $plan.Wrapper $Command 2>&1;if($LASTEXITCODE -ne 0){throw 'WinSW rechazó la operación. Revisar los logs protegidos; no repetir automáticamente.'}}
function Assert-Release($Plan){
 foreach($file in @($Plan.Entry,$Plan.NodePath,$Plan.ConfigFile,(Join-Path $Plan.ReleaseRoot 'node_modules\express\package.json'))){if(!(Test-Path -LiteralPath $file -PathType Leaf)){throw 'Falta un requisito del release, Node o configuración.'}}
 if(Test-Path -LiteralPath (Join-Path $Plan.ReleaseRoot '.env')){throw 'El release no debe contener .env.'}
 if((Get-Content -LiteralPath (Join-Path $Plan.ReleaseRoot 'package.json') -Raw | ConvertFrom-Json).name -ne 'la-plata-it-monitor'){throw 'Release no reconocido.'}
 $null=& $Plan.NodePath --version 2>&1;if($LASTEXITCODE -ne 0){throw 'No se pudo validar Node.'}
 $version=& $Plan.NodePath --version;if($version -notmatch '^v(\d+)\.' -or [int]$Matches[1] -lt 22){throw 'Se necesita Node.js 22 o posterior compatible con el proyecto.'}
}
$ServiceRoot=Resolve-ServicePath $ServiceRoot
$manifestFile=Join-Path $ServiceRoot 'service-manifest.json'
if($Action -in @('Plan','Install')){
 $plan=New-ServicePlan -ServiceRoot $ServiceRoot -ReleaseRoot $ReleaseRoot -NodePath $NodePath -ConfigFile $ConfigFile -LogRoot $LogRoot
 if($Action -eq 'Plan'){[pscustomobject]@{ServiceName=$plan.ServiceName;Account='NT AUTHORITY\LocalService';StartMode='Automatic (delayed)';ReleaseRoot=$plan.ReleaseRoot;Xml=$plan.Xml;ChangesApplied=$false};return}
}else{
 if(!(Test-Path -LiteralPath $manifestFile -PathType Leaf)){throw 'No hay manifiesto de un servicio administrado por este procedimiento.'}
 $manifest=Get-Content -LiteralPath $manifestFile -Raw | ConvertFrom-Json
 $target=if($Action -eq 'SwitchRelease'){$ReleaseRoot}else{$manifest.ReleaseRoot}
 $plan=New-ServicePlan -ServiceRoot $ServiceRoot -ReleaseRoot $target -NodePath $manifest.NodePath -ConfigFile $manifest.ConfigFile -LogRoot $manifest.LogRoot
 $ApprovedWrapperSha256=$manifest.ApprovedWrapperSha256
}
if(!$Apply -and $Action -ne 'Status'){throw 'No se aplicó nada. Revise Plan y use -Apply solo tras autorizar el despliegue.'}
if($Action -ne 'Status'){$principal=New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent());if(!$principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){throw 'Se requiere PowerShell elevado para modificar el servicio.'}}
if($Action -eq 'Install'){
 if(Get-Service -Name $plan.ServiceName -ErrorAction SilentlyContinue){throw 'El servicio ya existe. No se reemplaza ni se detiene.'}
 if(Test-Path -LiteralPath $ServiceRoot){throw 'El directorio del wrapper debe ser nuevo; no se sobreescriben instalaciones.'}
 if(Test-Path -LiteralPath $plan.LogRoot){throw 'El directorio de logs de una instalación nueva debe ser nuevo.'}
 Assert-Release $plan
 if(!$ApprovedWrapperSha256 -or !$WrapperSource -or (Get-FileHash -LiteralPath (Resolve-ServicePath $WrapperSource) -Algorithm SHA256).Hash -ne $ApprovedWrapperSha256){throw 'El wrapper no coincide con el SHA-256 aprobado.'}
 if($SecretFiles.Count -lt 4 -or $SecretFiles.Count -gt 16){throw 'Debe enumerar explícitamente configuración, entorno, clave AES y claves/certificados TLS.'}
 $privateRoot=Split-Path -Parent $plan.ConfigFile
 foreach($file in $SecretFiles){$resolved=Resolve-ServicePath $file;if((Split-Path -Parent $resolved) -ne $privateRoot -or !(Test-Path -LiteralPath $file -PathType Leaf)){throw 'Todos los secretos deben estar en el directorio privado dedicado de service.json.'}}
 $approvedFiles=@($SecretFiles+$plan.ConfigFile | ForEach-Object {Resolve-ServicePath $_})
 foreach($item in Get-ChildItem -LiteralPath $privateRoot -Force){if($item.PSIsContainer -or $item.FullName -notin $approvedFiles){throw 'El directorio privado debe ser dedicado y contener solo los archivos enumerados.'}}
 if(!$PSCmdlet.ShouldProcess($plan.ServiceName,'Instalar SIN iniciar; asignar LocalService, SID y permisos mínimos')){return}
 New-Item -ItemType Directory -Path $ServiceRoot | Out-Null
 Set-ServiceResourceAcl -LiteralPath $ServiceRoot -Rights ReadAndExecute
 if(!(Test-Path -LiteralPath $plan.LogRoot)){New-Item -ItemType Directory -Path $plan.LogRoot | Out-Null}
 Set-ServiceResourceAcl -LiteralPath $plan.LogRoot -Rights Modify
 Copy-Item -LiteralPath $WrapperSource -Destination $plan.Wrapper
 [IO.File]::WriteAllText($plan.XmlFile,$plan.Xml,[Text.UTF8Encoding]::new($false))
 Write-JsonFile $manifestFile @{ReleaseRoot=$plan.ReleaseRoot;PreviousReleaseRoot=$null;NodePath=$plan.NodePath;ConfigFile=$plan.ConfigFile;LogRoot=$plan.LogRoot;ApprovedWrapperSha256=$ApprovedWrapperSha256;XmlSha256=(Get-FileHash -LiteralPath $plan.XmlFile -Algorithm SHA256).Hash;InstallationState='Prepared';InstalledAt=[DateTime]::UtcNow.ToString('o')}
 Invoke-Wrapper 'install'
 $null=& sc.exe sidtype $plan.ServiceName unrestricted 2>&1;if($LASTEXITCODE -ne 0){throw 'No se pudo asignar el SID. Servicio instalado, no iniciado; revisar y corregir.'}
 $sid=(New-Object Security.Principal.NTAccount('NT SERVICE',$plan.ServiceName)).Translate([Security.Principal.SecurityIdentifier]).Value
 foreach($directory in @($ServiceRoot,$plan.ReleaseRoot)){Set-ServiceResourceAcl -LiteralPath $directory -Rights ReadAndExecute -ServiceSid $sid}
 Set-ServiceResourceAcl -LiteralPath $plan.LogRoot -Rights Modify -ServiceSid $sid
 Set-ServiceResourceAcl -LiteralPath $privateRoot -Rights ReadAndExecute -ServiceSid $sid
 foreach($file in @($SecretFiles+$plan.ConfigFile | Sort-Object -Unique)){Set-ServiceResourceAcl -LiteralPath $file -Rights Read -ServiceSid $sid}
 Write-JsonFile $manifestFile @{ReleaseRoot=$plan.ReleaseRoot;PreviousReleaseRoot=$null;NodePath=$plan.NodePath;ConfigFile=$plan.ConfigFile;LogRoot=$plan.LogRoot;ApprovedWrapperSha256=$ApprovedWrapperSha256;XmlSha256=(Get-FileHash -LiteralPath $plan.XmlFile -Algorithm SHA256).Hash;InstallationState='Installed';InstalledAt=[DateTime]::UtcNow.ToString('o')}
 Write-Output 'Servicio instalado y detenido. Validar permisos/configuración y autorizar Start por separado.';return
}
if(!(Test-Path -LiteralPath $plan.Wrapper) -or (Get-FileHash -LiteralPath $plan.Wrapper -Algorithm SHA256).Hash -ne $ApprovedWrapperSha256){throw 'Identidad del wrapper no verificada.'}
if((Get-FileHash -LiteralPath $plan.XmlFile -Algorithm SHA256).Hash -ne $manifest.XmlSha256){throw 'La configuración XML no coincide con el manifiesto. Revisar antes de operar.'}
$service=Get-CimInstance Win32_Service -Filter "Name='LaPlataITMonitor'"
if(!$service -or $service.PathName.Trim('"') -ne $plan.Wrapper -or $service.StartName -notin @('NT AUTHORITY\LocalService','NT AUTHORITY\Local Service')){throw 'El servicio no coincide con este manifiesto/cuenta. No se controla otro proceso.'}
if($Action -eq 'Status'){$service | Select-Object Name,State,StartMode,StartName,ProcessId;return}
if(!$PSCmdlet.ShouldProcess($plan.ServiceName,$Action)){return}
if($Action -eq 'SwitchRelease'){
 if($service.State -ne 'Stopped'){throw 'Detener explícitamente este servicio antes de cambiar de release.'}
 Assert-Release $plan
 $sid=(New-Object Security.Principal.NTAccount('NT SERVICE',$plan.ServiceName)).Translate([Security.Principal.SecurityIdentifier]).Value
 Set-ServiceResourceAcl -LiteralPath $plan.ReleaseRoot -Rights ReadAndExecute -ServiceSid $sid
 Copy-Item -LiteralPath $plan.XmlFile -Destination ($plan.XmlFile+'.previous')
 [IO.File]::WriteAllText($plan.XmlFile,$plan.Xml,[Text.UTF8Encoding]::new($false))
 $manifest.XmlSha256=(Get-FileHash -LiteralPath $plan.XmlFile -Algorithm SHA256).Hash
 $manifest.PreviousReleaseRoot=$manifest.ReleaseRoot;$manifest.ReleaseRoot=$plan.ReleaseRoot;Write-JsonFile $manifestFile $manifest
 Write-Output 'Release cambiado; no se inició el servicio ni se ejecutaron migraciones.';return
}
if($Action -eq 'Uninstall' -and $service.State -ne 'Stopped'){throw 'Detener explícitamente antes de desinstalar.'}
if($Action -in @('Start','Restart')){if($manifest.InstallationState -ne 'Installed'){throw 'Instalación incompleta; no iniciar hasta corregir permisos y revisar el manifiesto.'};Assert-Release $plan}
Invoke-Wrapper $Action.ToLowerInvariant()
Write-Output 'Operación completada. No se modificaron datos ni consentimiento global; revisar salud.'