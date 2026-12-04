$ErrorActionPreference = 'Stop'
$project = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\..'))
$archive = Join-Path $project 'artifacts\la-plata-linux-6542-r5-final.zip'
$expected = '64e0f43cced70172f3c023c0ee4b20150f016d6e804bdf1ca66246e8ddd9bd41'
if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $expected) { throw 'Local archive checksum mismatch.' }
$tag = [guid]::NewGuid().ToString('N')
$remoteArchive = '/home/lpsupp/laplata-6542-r5-' + $tag + '.zip'
$remoteReceipt = '/home/lpsupp/laplata-6542-r5-' + $tag + '.json'
$localReceipt = Join-Path $PSScriptRoot ('REMOTE-' + $tag + '.json')
$options = @('-o','StrictHostKeyChecking=yes','-o','ConnectTimeout=10')
Write-Host 'Transferencia + preflight + backup. No detiene el monitor ni aplica migraciones.'
Write-Host 'Ingrese la contrasena unicamente en los prompts de SSH/SCP/sudo. No se guarda.'
& scp.exe @options $archive ('lpsupp@10.0.111.140:' + $remoteArchive)
if ($LASTEXITCODE -ne 0) { throw 'SCP transfer failed.' }
$program = @'
import os,stat,pathlib,hashlib,zipfile,io,json,subprocess,pwd,datetime
P=pathlib.Path
source=P('__ARCHIVE__');receipt=P('__RECEIPT__')
root=P('/var/lib/la-plata-it-monitor-pilot');staging=root/'staging';target=staging/'6542-r5-__TAG__'
def safe(p):
 for x in [p,*p.parents]:
  s=x.lstat()
  if stat.S_ISLNK(s.st_mode) or s.st_uid!=0 or s.st_mode&0o022:raise RuntimeError('unprotected_staging_parent')
safe(root)
data=source.read_bytes()
digest=hashlib.sha256(data).hexdigest()
if digest!='64e0f43cced70172f3c023c0ee4b20150f016d6e804bdf1ca66246e8ddd9bd41':raise RuntimeError('remote_archive_checksum_mismatch')
if not staging.exists():staging.mkdir(mode=0o700)
safe(staging);target.mkdir(mode=0o700);safe(target)
with zipfile.ZipFile(io.BytesIO(data)) as z:
 if len(z.infolist())>2500 or sum(e.file_size for e in z.infolist())>50000000:raise RuntimeError('archive_limits')
 seen=set()
 for e in z.infolist():
  name=e.filename
  if name in seen or name.startswith('/') or '\\' in name or '..' in P(name).parts or stat.S_ISLNK(e.external_attr>>16):raise RuntimeError('unsafe_archive_entry')
  seen.add(name);p=target/name
  if e.is_dir():p.mkdir(parents=True,exist_ok=True,mode=0o755);continue
  p.parent.mkdir(parents=True,exist_ok=True,mode=0o755)
  with p.open('xb') as f:f.write(z.read(e))
  p.chmod(0o644)
env={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8'}
result={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'archiveSha256':digest,'staging':str(target),'backendStopped':False,'migrationApplied':False}
for action,args in [('audit',['audit.cjs',str(target)]),('preflight',['updater.cjs','preflight']),('prepare',['updater.cjs','prepare'])]:
 r=subprocess.run(['/usr/bin/node',*args],cwd=target,env=env,text=True,capture_output=True,timeout=600)
 if r.returncode:
  result[action]={'passed':False,'message':r.stderr.strip()[-600:]};break
 result[action]={'passed':True,'result':json.loads(r.stdout)}
user=pwd.getpwnam('lpsupp')
fd=os.open(receipt,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
with os.fdopen(fd,'w') as f:json.dump(result,f,indent=2);f.write('\n');f.flush();os.fsync(f.fileno());os.fchown(f.fileno(),user.pw_uid,user.pw_gid)
print(json.dumps(result),flush=True)
'@
$program = $program.Replace('__ARCHIVE__', $remoteArchive).Replace('__RECEIPT__', $remoteReceipt).Replace('__TAG__', $tag)
$encoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($program))
$remoteCommand = 'printf %s ' + $encoded + ' | base64 -d | sudo /usr/bin/python3 -'
& ssh.exe -tt @options lpsupp@10.0.111.140 $remoteCommand
if ($LASTEXITCODE -ne 0) { throw 'Remote preparation failed; do not apply.' }
& scp.exe @options ('lpsupp@10.0.111.140:' + $remoteReceipt) $localReceipt
if ($LASTEXITCODE -ne 0) { throw 'Receipt download failed.' }
Write-Host ('Evidencia guardada en: ' + $localReceipt)
Get-Content -LiteralPath $localReceipt
Read-Host 'Enter para cerrar'
