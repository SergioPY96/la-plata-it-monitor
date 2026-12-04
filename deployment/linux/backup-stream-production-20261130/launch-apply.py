import pathlib,base64,os,subprocess,json
p=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/backup-stream-production-20261130/apply-worker.py')
assert not p.exists()
p.write_bytes(base64.b64decode('__APPLY_WORKER_BASE64__'));os.chmod(p,0o600)
r=subprocess.run(['/usr/bin/systemd-run','--quiet','--unit=laplata-backup-stream-production-apply-20261130','--property=Type=exec','--property=RuntimeMaxSec=900','--property=MemoryMax=384M','--property=MemorySwapMax=0','--property=CPUQuota=50%','--property=TasksMax=96','--property=NoNewPrivileges=yes','/usr/bin/python3',str(p)],capture_output=True,text=True,timeout=30)
assert r.returncode==0,r.stderr[:300]
print(json.dumps({'launched':True,'unit':'laplata-backup-stream-production-apply-20261130'}))
