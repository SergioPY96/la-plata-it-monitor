import pathlib,json,re,gzip,base64,hashlib,subprocess
P=pathlib.Path;result={}
for file in ['/var/log/unattended-upgrades/unattended-upgrades-dpkg.log','/var/log/unattended-upgrades/unattended-upgrades.log','/var/log/apt/term.log','/var/log/apt/history.log']:
 p=P(file)
 if not p.exists() or p.stat().st_size>16*1024**2:continue
 lines=[]
 for i,l in enumerate(p.read_text(errors='replace').splitlines(),1):
  if not any(x in l.lower() for x in ['restart','postgres','monitor','2026-11-27','packages that will be upgraded']):continue
  # Commands exported only if they are service restarts with unit names, no arguments.
  m=re.fullmatch(r'\s*systemctl\s+restart\s+([a-zA-Z0-9_@.\-\s]+)\s*',l)
  if m:lines.append({'line':i,'event':'systemctl_restart','services':m.group(1).split()})
  elif 'needrestart' in l.lower():lines.append({'line':i,'event':'needrestart','mentionsPostgres':'postgres' in l.lower(),'mentionsMonitor':'monitor' in l.lower()})
  elif l.startswith(('Start-Date:','End-Date:','Log started:','Log ended:')) and '2026-11-27' in l:lines.append({'line':i,'event':'dated_boundary','text':l})
  elif '2026-11-27' in l and ('Packages that will be upgraded:' in l or 'All upgrades installed' in l):lines.append({'line':i,'event':'upgrade_status','text':l})
 result[file]=lines[-100:]
result['aptUnits']=subprocess.run(['/usr/bin/systemctl','show','apt-daily-upgrade.service','apt-daily-upgrade.timer','-p','Id,ActiveState,Result,ExecMainStartTimestamp,ExecMainExitTimestamp,LastTriggerUSec,NextElapseUSecRealtime'],capture_output=True,text=True,timeout=10).stdout
raw=gzip.compress(json.dumps(result).encode(),mtime=0);v=base64.b64encode(raw).decode();print('DETAIL_BEGIN')
for i in range(0,len(v),50):print('DETAIL_DATA='+v[i:i+50])
print('DETAIL_SHA256='+hashlib.sha256(raw).hexdigest());print('DETAIL_END')
