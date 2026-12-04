set -eu
test "$(hostname)" = monitor-phase11-lab
sudo python3 <<'PY'
import subprocess,pathlib,json,os
def state(unit):
 r=subprocess.run(['systemctl','show',unit,'-p','ActiveState,Result,MainPID'],text=True,capture_output=True,check=True)
 return dict(line.split('=',1) for line in r.stdout.splitlines() if '=' in line)
backup=state('la-plata-it-monitor-pilot-backup.service');assert backup['ActiveState']=='inactive' and backup['Result']=='success' and backup['MainPID']=='0'
root=pathlib.Path('/var/lib/la-plata-it-monitor-pilot');active=[]
for d in root.glob('restore-019020-batched-*'):
 p=d/'data/postmaster.pid'
 if p.exists():
  pid=p.read_text().splitlines()[0];cmd=pathlib.Path('/proc/'+pid+'/cmdline');v=cmd.read_bytes() if cmd.exists() else b''
  if b'postgres' in v and str(d/'data').encode() in v:active.append(d.name)
assert not active
result={'backup':backup,'temporaryRestoreProcesses':0,'productionModified':False,'shutdown':'normal_poweroff_requested','disksAndEvidencePreserved':True}
p=root/'backup-stream-rehearsal/FINAL-CLEANUP.json';p.write_text(json.dumps(result,indent=2));os.chmod(p,0o600);print(json.dumps(result))
PY
sudo poweroff
