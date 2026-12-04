// Correct the laboratory reference point. Never edits the backup or receipts.
const fs=require('fs'),cp=require('child_process');
let script='set -eu\nprintf %s '+fs.readFileSync(__dirname+'/source-proof.py').toString('base64')+' | base64 -d > /home/lab/backup-stream-tests/source-proof.py\n';
const code=String.raw`import pathlib,json,subprocess,datetime
r=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/backup-stream-rehearsal')
assert json.loads((r/'PROGRESS.json').read_text())['phase']=='full_restore_of_same_encrypted_snapshot_twice'
assert not (r/'SOURCE-PRE-STATIC.json').exists() and not (r/'SOURCE-BEFORE-BOUNDS.json').exists()
q="SELECT json_build_object('max_id',max(id),'last_at',max(created_at),'valid_lifecycle',bool_and(action IN('runtime_stop','runtime_restart','runtime_restore') AND branch_id IS NULL AND device_id IS NULL AND interval_seconds IS NULL)) FROM monitoring_audit WHERE id>54"
p=subprocess.run(['/usr/sbin/runuser','-u','postgres','--','/usr/bin/psql','-XqAt','-d','laplata_monitor_pilot','-c',q],capture_output=True,text=True,check=True)
v=json.loads(p.stdout);assert v['valid_lifecycle']
backup=json.loads((r/'BACKUP-RESULT.json').read_text());stamp=pathlib.Path(backup['backup']['file']).name.split('-')[0]
started=datetime.datetime.strptime(stamp,'%Y%m%dT%H%M%S%fZ').replace(tzinfo=datetime.timezone.utc)
assert datetime.datetime.fromisoformat(v['last_at'])<started
(r/'SOURCE-BEFORE.json').rename(r/'SOURCE-PRE-STATIC.json')
print('reference_pre_static_preserved')
`;
script+="sudo python3 -c \"import base64;exec(base64.b64decode('"+Buffer.from(code).toString('base64')+"'))\"\n";
script+='sudo python3 /home/lab/backup-stream-tests/source-proof.py /var/lib/la-plata-it-monitor-pilot/backup-stream-rehearsal/SOURCE-BEFORE.json\n';
const result=cp.spawnSync(process.execPath,[__dirname+'/../restore-cursor-20261126/lab-ssh.cjs'],{input:script,encoding:'utf8',timeout:600000,env:{...process.env,LAPLATA_LAB_INSTANCE:'updater019020-finalpilot'}});fs.writeFileSync(__dirname+'/REFERENCE-REFRESH.log',(result.stdout||'')+(result.stderr||''));console.log(result.stdout,result.stderr);process.exitCode=result.status??1;
