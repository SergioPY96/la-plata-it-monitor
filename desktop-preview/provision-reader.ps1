param([Parameter(Mandatory=$true)][string]$Server,[ValidateSet('Preview','Development')][string]$ReaderProfile='Preview')
$ErrorActionPreference='Stop'
$uri=[uri]$Server
if($uri.Scheme -ne 'https' -or $uri.UserInfo -or $uri.Query -or $uri.Fragment -or $uri.AbsolutePath -ne '/'){throw 'Use exclusivamente un origen HTTPS sin ruta, credenciales ni parámetros.'}
$readerRelative=if ($ReaderProfile -eq 'Development') {'com.laplata.itmonitor.dev\reader'} else {'com.laplata.itmonitor.preview\reader'}
$folder=Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) $readerRelative
$file=Join-Path $folder 'credential.dpapi'
if(Test-Path -LiteralPath $file){throw 'La credencial de PRUEBAS ya existe. Respaldar y revisar antes de reemplazar.'}
New-Item -ItemType Directory -Path $folder -Force | Out-Null
if((Get-Item -LiteralPath $folder).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'No se permiten enlaces en la carpeta de lectura'}
$sid=[Security.Principal.WindowsIdentity]::GetCurrent().User
$acl=New-Object Security.AccessControl.DirectorySecurity
$acl.SetAccessRuleProtection($true,$false);$acl.SetOwner($sid)
foreach($principal in @($sid,[Security.Principal.SecurityIdentifier]::new('S-1-5-18'))){$acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($principal,'FullControl','ContainerInherit,ObjectInherit','None','Allow'))}
Set-Acl -LiteralPath $folder -AclObject $acl
$secret=Read-Host 'Credencial exclusiva de lector (lprgrant_...). No utilizar clave administrativa' -AsSecureString
$pointer=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
try{$value=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer);if($value -notmatch '^lprgrant_[A-Za-z0-9_-]{43}$'){throw 'La credencial debe ser de lector; se rechazó otro formato'};$json=[pscustomobject]@{version=1;server=$uri.GetLeftPart([UriPartial]::Authority);credential=$value}|ConvertTo-Json -Compress;Add-Type -AssemblyName System.Security;$bytes=[Text.Encoding]::UTF8.GetBytes($json);try{$encrypted=[Security.Cryptography.ProtectedData]::Protect($bytes,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser);[IO.File]::WriteAllBytes($file,$encrypted)}finally{[Array]::Clear($bytes,0,$bytes.Length)}}finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer);$secret.Dispose();$value=$null;$json=$null}
Write-Output 'Autorización de lectura cifrada mediante DPAPI en el perfil exclusivo de PRUEBAS. No se modificó producción.'
