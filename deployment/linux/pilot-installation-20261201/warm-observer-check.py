import pathlib,json,subprocess,os,datetime
P=pathlib.Path;W=P('/var/lib/la-plata-it-monitor-pilot/pilot-installation-20261201');D=P('/var/lib/la-plata-it-monitor-pilot/observer-0103')
r=subprocess.run(['/usr/bin/node','/opt/la-plata-it-monitor-pilot/observer-0103/runner.cjs','--check'],capture_output=True,text=True,timeout=45)
assert r.returncode==0,'observer_readonly_check_failed'
v={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'check':json.loads(r.stdout),'resource':json.loads((D/'RESOURCE.json').read_text())}
p=W/'RESOURCE-WARMUP.json';p.write_text(json.dumps(v,indent=2));os.chmod(p,0o600);print(json.dumps(v))
