"""Only manager/package metadata; no application requests, SQL contents or DVR reads."""
import pathlib,json,subprocess,datetime
P=pathlib.Path
def command(args):
 r=subprocess.run(args,capture_output=True,text=True,timeout=30)
 rows=[]
 for line in r.stdout.splitlines():
  try:
   x=json.loads(line);rows.append({k:x.get(k) for k in ['__REALTIME_TIMESTAMP','MESSAGE','UNIT','JOB_TYPE','JOB_RESULT','_BOOT_ID']})
  except ValueError:pass
 return {'status':r.returncode,'records':rows}
window=['--since=2026-12-01 09:15:00 UTC','--until=2026-12-01 09:45:00 UTC']
units=['-u','la-plata-it-monitor-pilot.service','-u','postgresql@16-main.service','-u','postgresql.service']
common=['journalctl','--no-pager','-o','json','-n','80',*window]
out={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'manager':command([*common,*units,'_PID=1']),
'ownNamespace':command([*common,'--namespace=la-plata-it-monitor-pilot',*units,'_PID=1']),
'packageServices':command([*common,'-u','apt-daily-upgrade.service','-u','unattended-upgrades.service'])}
# APT package names/dates only. Do not export command lines or repository URLs.
p=P('/var/log/apt/history.log');package=[]
if p.exists():
 for block in p.read_text(errors='replace').split('\n\n'):
  if 'Start-Date: 2026-12-01' in block:
   package.extend(line[:3000] for line in block.splitlines() if line.startswith(('Start-Date:','End-Date:','Upgrade:','Install:','Remove:')))
out['aptPackageSummary']=package
print(json.dumps(out))
