[CmdletBinding(SupportsShouldProcess=$true,ConfirmImpact='High')]
param([ValidateSet('Prepare','Cleanup')][string]$Action='Prepare',[string]$LabRoot='C:\LaPlataLab652',[string]$PgBin,[switch]$Apply)
$ErrorActionPreference='Stop'
$bundle=Split-Path -Parent $PSScriptRoot
Import-Module (Join-Path $bundle 'management\ServiceTools.psm1') -Force
$LabRoot=Resolve-ServicePath $LabRoot
if((Split-Path -Leaf $LabRoot) -ne 'LaPlataLab652'){throw 'Se requiere una carpeta dedicada llamada LaPlataLab652.'}
if(!$Apply){throw 'Revisar la guía y usar -Apply explícitamente.'}
$principal=[Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
if(!$principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){throw 'Ejecutar en PowerShell elevado dentro de la VM.'}
if($Action -eq 'Cleanup'){
 if(Get-Service LaPlataITMonitor,LaPlataITMonitorPgLab652 -ErrorAction SilentlyContinue){throw 'Desinstalar los dos servicios de laboratorio primero.'}
 & node.exe (Join-Path $PSScriptRoot 'lab.cjs') cleanup-check $LabRoot
 if($LASTEXITCODE -ne 0){throw 'No se confirmó parada y pertenencia del clúster.'}
 if($PSCmdlet.ShouldProcess($LabRoot,'Borrar exclusivamente el laboratorio ficticio verificado')){Remove-Item -LiteralPath $LabRoot -Recurse -Force};return
}
if(Test-Path -LiteralPath $LabRoot){throw 'No se sobreescribe un laboratorio existente.'}
$PgBin=Resolve-ServicePath $PgBin
foreach($name in @('initdb.exe','pg_ctl.exe','postgres.exe')){if(!(Test-Path -LiteralPath (Join-Path $PgBin $name))){throw 'Faltan binarios PostgreSQL aprobados.'}}
if(!$PSCmdlet.ShouldProcess($LabRoot,'Crear secretos ficticios, certificado local y clúster PostgreSQL exclusivo; no registrar servicios')){return}
New-Item -ItemType Directory -Path $LabRoot | Out-Null
Set-ServiceResourceAcl -LiteralPath $LabRoot -Rights ReadAndExecute
foreach($name in @('private','admin','pglog')){New-Item -ItemType Directory -Path (Join-Path $LabRoot $name)|Out-Null;Set-ServiceResourceAcl -LiteralPath (Join-Path $LabRoot $name) -Rights ReadAndExecute}
Import-Module (Join-Path $PSScriptRoot 'LabCertificate.psm1') -Force
New-LabCertificate -PrivateRoot (Join-Path $LabRoot 'private')
& node.exe (Join-Path $PSScriptRoot 'lab.cjs') prepare $LabRoot $PgBin
if($LASTEXITCODE -ne 0){throw 'Preparación detenida. No instalar servicios; revisar laboratorio parcial protegido.'}
'Laboratorio preparado y PostgreSQL detenido. No se registraron servicios.'