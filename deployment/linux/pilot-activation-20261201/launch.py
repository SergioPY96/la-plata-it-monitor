import pathlib,base64,os,subprocess,json
W=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/pilot-activation-20261201');p=W/'activate.py'
assert not p.exists() and json.loads((W/'SANDBOX-VERIFIED.json').read_text())['passed']
p.write_bytes(base64.b64decode('__ACTIVATOR_BASE64__'));os.chmod(p,0o600)
r=subprocess.run(['/usr/bin/systemd-run','--quiet','--unit=laplata-pilot-0103-activation-20261201','--property=Type=exec','--property=RuntimeMaxSec=1900','--property=TimeoutStopSec=100','--property=MemoryMax=192M','--property=MemorySwapMax=0','--property=CPUQuota=25%','--property=TasksMax=64','--property=NoNewPrivileges=yes','/usr/bin/python3',str(p)],capture_output=True,text=True,timeout=30)
assert r.returncode==0,r.stderr[:300]
print(json.dumps({'launched':True,'coordinator':'laplata-pilot-0103-activation-20261201','activationOnlyAfterDueWindowAndSafetyGates':True}))
