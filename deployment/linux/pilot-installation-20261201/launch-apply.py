import pathlib,subprocess,base64,os,json
W=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/pilot-installation-20261201');p=W/'apply-worker.py'
assert not p.exists();p.write_bytes(base64.b64decode('__WORKER_BASE64__'));os.chmod(p,0o600)
r=subprocess.run(['/usr/bin/systemd-run','--quiet','--unit=laplata-pilot-cas-install-20261201','--property=Type=exec','--property=RuntimeMaxSec=900','--property=MemoryMax=512M','--property=MemorySwapMax=0','--property=CPUQuota=25%','--property=TasksMax=96','--property=NoNewPrivileges=yes','/usr/bin/python3',str(p)],capture_output=True,text=True,timeout=30)
assert r.returncode==0,r.stderr[:300]
print(json.dumps({'launched':True,'pilotWillRemainInactive':True}))
