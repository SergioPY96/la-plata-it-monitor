Set-StrictMode -Version Latest
function Resolve-ServicePath([string]$Value) {
 if ([string]::IsNullOrWhiteSpace($Value) -or $Value -notmatch '^[A-Za-z]:\\' -or $Value -match '[%\r\n"]') { throw 'Se requiere una ruta absoluta en disco local, sin expansiones.' }
 $resolved=[IO.Path]::GetFullPath($Value).TrimEnd('\')
 if($resolved.Length -le 3){throw 'No se permite la raíz de una unidad.'}
 $drive=New-Object IO.DriveInfo([IO.Path]::GetPathRoot($resolved))
 if($drive.DriveType -ne [IO.DriveType]::Fixed -or $drive.DriveFormat -ne 'NTFS'){throw 'Se requiere un disco local NTFS; no se permiten unidades mapeadas ni removibles.'}
 $cursor=$resolved
 while($cursor){if(Test-Path -LiteralPath $cursor){if((Get-Item -LiteralPath $cursor -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'No se permiten enlaces ni puntos de reanálisis en rutas del servicio.'}};$parent=Split-Path -Parent $cursor;if($parent -eq $cursor){break};$cursor=$parent}
 return $resolved
}
function New-ServicePlan {
 param([Parameter(Mandatory)][string]$ServiceRoot,[Parameter(Mandatory)][string]$ReleaseRoot,[Parameter(Mandatory)][string]$NodePath,[Parameter(Mandatory)][string]$ConfigFile,[Parameter(Mandatory)][string]$LogRoot)
 $service=Resolve-ServicePath $ServiceRoot;$release=Resolve-ServicePath $ReleaseRoot;$node=Resolve-ServicePath $NodePath;$config=Resolve-ServicePath $ConfigFile;$logs=Resolve-ServicePath $LogRoot
 $privateRoot=Resolve-ServicePath (Split-Path -Parent $config)
 $directories=@($service,$release,$logs,$privateRoot)
 for($i=0;$i -lt $directories.Count;$i++){for($j=$i+1;$j -lt $directories.Count;$j++){if($directories[$i] -eq $directories[$j] -or $directories[$i].StartsWith($directories[$j]+'\',[StringComparison]::OrdinalIgnoreCase) -or $directories[$j].StartsWith($directories[$i]+'\',[StringComparison]::OrdinalIgnoreCase)){throw 'Servicio, release y logs deben estar en directorios separados.'}}}
 if($config.StartsWith($release+'\',[StringComparison]::OrdinalIgnoreCase) -or $config.StartsWith($logs+'\',[StringComparison]::OrdinalIgnoreCase)){throw 'La configuración debe estar fuera del código y los logs.'}
 $entry=Join-Path $release 'backend\src\windows-service\entry.js'
 $escape={param($v)[Security.SecurityElement]::Escape($v)}
 $nodeXml=& $escape $node;$entryXml=& $escape ('"'+$entry+'"');$releaseXml=& $escape $release;$configXml=& $escape $config;$logsXml=& $escape $logs
 $xml=@"
<service>
 <id>LaPlataITMonitor</id><name>La Plata IT Monitor Backend</name>
 <description>Backend central independiente de Tauri. Consentimiento de monitoreo persistente en PostgreSQL.</description>
 <executable>$nodeXml</executable><arguments>$entryXml</arguments><workingdirectory>$releaseXml</workingdirectory>
 <env name="LAPLATA_SERVICE_CONFIG" value="$configXml" />
 <env name="NODE_OPTIONS" value="" /><env name="NODE_PATH" value="" />
 <startmode>Automatic</startmode><delayedAutoStart>true</delayedAutoStart>
 <serviceaccount><domain>NT AUTHORITY</domain><user>LocalService</user></serviceaccount>
 <stoptimeout>60 sec</stoptimeout><stopparentprocessfirst>true</stopparentprocessfirst>
 <onfailure action="restart" delay="30 sec" /><onfailure action="restart" delay="120 sec" /><onfailure action="none" />
 <resetfailure>1 hour</resetfailure>
 <logpath>$logsXml</logpath><log mode="roll-by-size"><sizeThreshold>10240</sizeThreshold><keepFiles>8</keepFiles></log>
</service>
"@
 return [pscustomobject]@{ServiceName='LaPlataITMonitor';ServiceRoot=$service;ReleaseRoot=$release;NodePath=$node;ConfigFile=$config;LogRoot=$logs;Entry=$entry;Wrapper=(Join-Path $service 'LaPlataITMonitor.exe');XmlFile=(Join-Path $service 'LaPlataITMonitor.xml');Xml=$xml}
}
function Set-ServiceResourceAcl {
 param([Parameter(Mandatory)][string]$LiteralPath,[Parameter(Mandatory)][string]$Rights,[string]$ServiceSid)
 $item=Get-Item -LiteralPath (Resolve-ServicePath $LiteralPath) -Force
 if($item.PSIsContainer){$acl=New-Object Security.AccessControl.DirectorySecurity;$inheritance=[Security.AccessControl.InheritanceFlags]'ContainerInherit,ObjectInherit'}else{$acl=New-Object Security.AccessControl.FileSecurity;$inheritance=[Security.AccessControl.InheritanceFlags]::None}
 $acl.SetAccessRuleProtection($true,$false)
 foreach($sid in @('S-1-5-18','S-1-5-32-544')){$identity=New-Object Security.Principal.SecurityIdentifier($sid);$rule=New-Object Security.AccessControl.FileSystemAccessRule($identity,'FullControl',$inheritance,'None','Allow');$acl.AddAccessRule($rule)}
 if($ServiceSid){$identity=New-Object Security.Principal.SecurityIdentifier($ServiceSid);$rule=New-Object Security.AccessControl.FileSystemAccessRule($identity,$Rights,$inheritance,'None','Allow');$acl.AddAccessRule($rule)}
 Set-Acl -LiteralPath $item.FullName -AclObject $acl
}
Export-ModuleMember -Function Resolve-ServicePath,New-ServicePlan,Set-ServiceResourceAcl