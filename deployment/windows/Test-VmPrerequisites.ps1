[CmdletBinding()]
param([string]$ProjectRoot='C:\Proyectos\la-plata-it-monitor')
# Solo inventario: no abre conexiones SQL/ISAPI, no lee .env, no instala ni modifica nada.
$ErrorActionPreference='Stop'
$os=Get-CimInstance Win32_OperatingSystem
$identity=[Security.Principal.WindowsIdentity]::GetCurrent()
$principal=[Security.Principal.WindowsPrincipal]::new($identity)
$node=Get-Command node.exe -ErrorAction SilentlyContinue
$nodeVersion=$null
if($node){try{$version=& $node.Source --version 2>$null;if($LASTEXITCODE -eq 0 -and $version -match '^v\d+\.\d+\.\d+$'){$nodeVersion=$version}}catch{}}
$dotNet=Get-ItemProperty -LiteralPath 'HKLM:\SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full' -ErrorAction SilentlyContinue
$postgresBins=@()
$pgRoot=Join-Path $env:ProgramFiles 'PostgreSQL'
if(Test-Path -LiteralPath $pgRoot){foreach($directory in Get-ChildItem -LiteralPath $pgRoot -Directory){$bin=Join-Path $directory.FullName 'bin';if((Test-Path -LiteralPath (Join-Path $bin 'initdb.exe')) -and (Test-Path -LiteralPath (Join-Path $bin 'pg_ctl.exe'))){$postgresBins+=$bin}}}
$service=Get-Service -Name 'LaPlataITMonitor' -ErrorAction SilentlyContinue
$ambientNames=@('PGHOST','PGPORT','PGDATABASE','PGUSER','PGPASSWORD','DATABASE_URL','PGOPTIONS','ISAPI_ALLOWED_TARGETS','ISAPI_DISCOVERY_TARGETS','ISAPI_CREDENTIAL_KEY_FILE','LAPLATA_SERVICE_CONFIG')
$ambientPresent=@($ambientNames | Where-Object {-not [string]::IsNullOrEmpty([Environment]::GetEnvironmentVariable($_))})
[pscustomobject]@{
 CollectedAtUtc=[DateTime]::UtcNow.ToString('o')
 Windows=$os.Caption
 Version=$os.Version
 Architecture=$os.OSArchitecture
 PowerShell=$PSVersionTable.PSVersion.ToString()
 Elevated=$principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
 Node=$nodeVersion
 NodePath=if($node){$node.Source}else{$null}
 DotNet4Release=if($dotNet){$dotNet.Release}else{$null}
 PostgreSqlTestBins=$postgresBins
 EdgeAvailable=((Test-Path -LiteralPath 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe') -or (Test-Path -LiteralPath 'C:\Program Files\Microsoft\Edge\Application\msedge.exe'))
 ProjectExists=(Test-Path -LiteralPath $ProjectRoot -PathType Container)
 SourceDotenvPresent=(Test-Path -LiteralPath (Join-Path $ProjectRoot '.env') -PathType Leaf)
 AmbientConfigurationNames=$ambientPresent
 ServiceAlreadyRegistered=[bool]$service
 ServiceStatus=if($service){$service.Status.ToString()}else{$null}
 VmConfigurationVerified=$false
 IsolationStatus='Pending: do not start service or backend with existing configuration'
} | ConvertTo-Json -Depth 4