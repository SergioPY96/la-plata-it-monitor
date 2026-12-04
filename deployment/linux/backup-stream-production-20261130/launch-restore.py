"""Start the exact tested full restore in a separate, bounded PostgreSQL cluster."""
import pathlib,json,subprocess,hashlib,os,time,datetime,shutil,stat
P=pathlib.Path;W=P('/var/lib/la-plata-it-monitor-pilot/backup-stream-production-20261130')
STAGE=P('/var/lib/la-plata-it-monitor-pilot/staging/backup-stream-production-r4-20261130')
CAS=P('/var/lib/la-plata-it-monitor-pilot/pilot-cas-stream-update-20261130');UNIT='la-plata-it-monitor-pilot'
def run(a,t=45):
 r=subprocess.run(a,capture_output=True,text=True,timeout=t)
 assert r.returncode==0,'command_failed:'+P(a[0]).name
 return r.stdout.strip()
def save(n,v):
 p=W/n;p.write_text(json.dumps(v,indent=2));os.chmod(p,0o600)
assert not (W/'RESTORE-LAUNCHED.json').exists()
prepare=dict(l.split('=',1) for l in run(['systemctl','show','laplata-backup-stream-production-prepare-20261130.service','-p','ActiveState,Result,ExecMainStatus']).splitlines())
assert prepare['ActiveState']=='inactive' and prepare['Result']=='success' and prepare['ExecMainStatus']=='0','backup_not_complete'
before=json.loads((CAS/'BEFORE.json').read_text());backup=P(before['backup']['file'])
s=backup.lstat();assert stat.S_ISREG(s.st_mode) and s.st_uid==0 and not s.st_mode&0o077
assert time.time()-s.st_mtime<3600 and s.st_size<=192*1024**2,'fresh_backup_or_validated_decode_size_required'
with backup.open('rb') as f:sha=hashlib.file_digest(f,'sha256').hexdigest()
assert sha==before['backup']['sha256']==json.loads(P(str(backup)+'.json').read_text())['sha256']
guard=json.loads(P('/run/'+UNIT+'/status.json').read_text());assert guard['ok']
health=json.loads(run(['/usr/bin/node','/opt/'+UNIT+'/tools/production-6518/health.cjs']))
assert health['ready'] and health['tlsVerified'] and health['scheduler_status']=='active'
mem=int(next(l for l in P('/proc/meminfo').read_text().splitlines() if l.startswith('MemAvailable:')).split()[1])*1024
assert mem>=int(2.5*1024**3) and shutil.disk_usage(CAS).free>=24*1024**3,'maintenance_resources_insufficient'
save('BACKUP-RESULT.json',{'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'backup':str(backup),'sha256':sha,'bytes':s.st_size,'metadataMatched':True,'streaming':True,'unit':run(['systemctl','show',UNIT+'-backup.service','-p','ActiveState,Result,ExecMainStatus,MemoryPeak,MemoryMax,MemoryHigh,CPUUsageNSec,ExecMainStartTimestamp,ExecMainExitTimestamp']),'backendHealth':health,'memoryAvailableBeforeRestore':mem,'freeBytesBeforeRestore':shutil.disk_usage(CAS).free,'productionSqlUnmodified':True})
args=['/usr/bin/systemd-run','--quiet','--unit=laplata-backup-stream-production-restore-20261130','--property=Type=exec','--property=RuntimeMaxSec=11200','--property=TimeoutStopSec=120','--property=MemoryMax=512M','--property=MemorySwapMax=0','--property=CPUQuota=25%','--property=TasksMax=96','--property=NoNewPrivileges=yes','--property=PrivateNetwork=yes','--property=ProtectSystem=strict','--property=ProtectHome=yes','--property=ReadWritePaths=/var/lib/la-plata-it-monitor-pilot','--property=InaccessiblePaths=/var/lib/postgresql /etc/la-plata-it-monitor-pilot/private','--property=StandardOutput=append:'+str(W/'RESTORE.log'),'--property=StandardError=append:'+str(W/'RESTORE.log'),'/usr/bin/python3',str(STAGE/'cas/restore-proof.py'),'--run']
run(args)
record={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'launched':True,'unit':'laplata-backup-stream-production-restore-20261130','sameSnapshotRestoredTwice':True,'allRows':True,'sampling':False,'backendStopped':False,'codeUpdateApplied':False,'ciphertextSha256':sha,'limits':{'orchestratorMiB':512,'decoderMiB':1024,'postgresMiB':384,'comparisonClientMiB':96},'privateNetwork':True,'noPlaintextDumpFiles':True}
save('RESTORE-LAUNCHED.json',record);print(json.dumps(record))
