import pathlib,base64,os,subprocess,json
W=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/pilot-installation-20261201');p=W/'api-check.cjs'
assert not p.exists();p.write_bytes(base64.b64decode('__API_CHECK_BASE64__'));os.chmod(p,0o600)
r=subprocess.run(['/usr/bin/node',str(p)],capture_output=True,text=True,timeout=100)
assert r.returncode==0,'api_check_failed:'+r.stderr[:300]
print(r.stdout)
