$ErrorActionPreference='Stop'
$hostFile=Join-Path $env:TEMP 'laplata-653-known-hosts'
$fingerprint=& ssh-keygen.exe -lf $hostFile -E sha256
if ($LASTEXITCODE -ne 0 -or $fingerprint -notmatch 'SHA256:gMI6Vkuk\+oNwckZivmmUTmjWLSjb1ate9pLcos/Py0A(?:\s|$)') { throw 'Huella no verificada' }
Write-Host 'SOLO LECTURA. Se mostraran inmediatamente los prompts SSH y sudo. No escribir contrasenas hasta ver el prompt correspondiente.'
$auditSource=Join-Path $PSScriptRoot 'audit-readonly-659.cjs'
$raw=[IO.File]::ReadAllBytes($auditSource)
$memory=[IO.MemoryStream]::new()
$gzip=[IO.Compression.GZipStream]::new($memory,[IO.Compression.CompressionMode]::Compress,$true)
try { $gzip.Write($raw,0,$raw.Length) } finally { $gzip.Dispose() }
$payload=[Convert]::ToBase64String($memory.ToArray())
$memory.Dispose()
$remote='printf %s '+$payload+' | base64 -d | gzip -dc | sudo -- /usr/bin/env -i PATH=/usr/sbin:/usr/bin:/sbin:/bin LANG=C.UTF-8 LAPLATA_READONLY_AUDIT=659 /usr/bin/node --input-type=commonjs'
if($remote.Length -gt 20000){throw 'Paquete de auditoria demasiado grande para este lanzador'}
$sshArgs=@('-tt','-o','StrictHostKeyChecking=yes','-o',('UserKnownHostsFile='+$hostFile),'-o','GlobalKnownHostsFile=NUL','-o','KexAlgorithms=curve25519-sha256','-o','HostKeyAlgorithms=ssh-ed25519','-o','PubkeyAuthentication=no','-o','PreferredAuthentications=password','-o','NumberOfPasswordPrompts=1','-o','ConnectTimeout=10','-o','ServerAliveInterval=15','-o','ServerAliveCountMax=2','lpsupp@10.0.111.140',$remote)
$start=[Diagnostics.ProcessStartInfo]::new()
$start.FileName=(Get-Command ssh.exe).Source
$start.WorkingDirectory=$env:TEMP
$start.UseShellExecute=$false
$start.CreateNoWindow=$false
$start.RedirectStandardOutput=$true
$start.RedirectStandardError=$false
$start.RedirectStandardInput=$false
$start.Arguments=($sshArgs | ForEach-Object { if($_.Contains('"')){throw 'Argumento inesperado'}; '"'+$_+'"' }) -join ' '
$process=[Diagnostics.Process]::new()
$process.StartInfo=$start
$received=[Text.StringBuilder]::new()
$sshExit=255
try {
 if(!$process.Start()){throw 'No se pudo iniciar SSH'}
 while(($character=$process.StandardOutput.Read()) -ge 0){[Console]::Write([char]$character);[void]$received.Append([char]$character)}
 $process.WaitForExit()
 $sshExit=$process.ExitCode
} finally { $process.Dispose() }
$text=$received.ToString()
$begin=$text.IndexOf('AUDIT_BEGIN=6.5.9')
$end=$text.IndexOf('AUDIT_END=6.5.9')
if($begin -ge 0 -and $end -gt $begin){
 $report=$text.Substring($begin,$end-$begin+'AUDIT_END=6.5.9'.Length)
 [IO.File]::WriteAllText((Join-Path $env:TEMP 'laplata-659-inventory.txt'),$report,[Text.UTF8Encoding]::new($false))
} elseif($sshExit -eq 0){$sshExit=254}
[IO.File]::WriteAllText((Join-Path $env:TEMP 'laplata-659-completed.txt'),[string]$sshExit)
Write-Host ('Auditoria finalizada. Codigo SSH: '+$sshExit)
Read-Host 'Enter para cerrar'