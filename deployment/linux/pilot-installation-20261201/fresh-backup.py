import pathlib,subprocess,json,os,datetime
P=pathlib.Path;W=P('/var/lib/la-plata-it-monitor-pilot/pilot-installation-20261201');U='la-plata-it-monitor-pilot'
assert (W/'PREFLIGHT.json').exists() and not (W/'FRESH-BACKUP-INTENT.json').exists()
def run(a):
 r=subprocess.run(a,capture_output=True,text=True,timeout=30);assert r.returncode==0;return r.stdout.strip()
s=dict(x.split('=',1) for x in run(['systemctl','show',U+'-backup.service','-p','ActiveState,MainPID,Result']).splitlines())
assert s['ActiveState']=='inactive' and s['MainPID']=='0' and s['Result']=='success'
assert not P('/run/'+U+'/backup.lock').exists()
assert json.loads(P('/run/'+U+'/status.json').read_text())['ok']
v={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'existingNames':sorted(p.name for p in P('/var/backups/'+U).glob('*.dump.cms')),'existingRestoreReceiptRetained':True,'intervalsChanged':False}
p=W/'FRESH-BACKUP-INTENT.json';p.write_text(json.dumps(v,indent=2));os.chmod(p,0o600)
run(['systemctl','start','--no-block',U+'-backup.service']);print(json.dumps({'started':True,'backendStopped':False}))
