import pathlib,base64,os,subprocess,json
p=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/backup-stream-production-20261130/metrics.py')
assert not p.exists();p.write_bytes(base64.b64decode('__METRICS_BASE64__'));os.chmod(p,0o600)
r=subprocess.run(['/usr/bin/systemd-run','--quiet','--unit=laplata-backup-stream-production-metrics-20261130','--property=RuntimeMaxSec=14400','--property=MemoryMax=64M','--property=MemorySwapMax=0','--property=CPUQuota=5%','--property=TasksMax=16','/usr/bin/python3',str(p)],capture_output=True,text=True,timeout=30)
assert r.returncode==0
print(json.dumps({'metricsStarted':True,'intervalSeconds':0.5,'memoryMaxMiB':64}))
