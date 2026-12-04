import pathlib,hashlib,subprocess,json,importlib.util,datetime
ROOT=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/channel-metadata-validation');TOOLS=pathlib.Path('/opt/la-plata-it-monitor-pilot/tools/production-6518')
def run(args):
    p=subprocess.run(args,text=True,capture_output=True,timeout=90)
    if p.returncode:raise RuntimeError('final_check_command_failed')
    return p.stdout.strip()
p=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/staging/6542-r5-943bbc69217342a89044c61370a9efcf/legacy-6532.py')
assert hashlib.sha256(p.read_bytes()).hexdigest()=='d884a4582fb786fbb43b5df335e410c3558b4e56fd5a85c90fcd55b00db369b8'
s=importlib.util.spec_from_file_location('legacy',p);m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
before=json.loads((ROOT/'PROMOTION-BEFORE.json').read_text());cut=json.loads((ROOT/'BEFORE.json').read_text())['totals']
health=json.loads(run(['node',str(TOOLS/'health.cjs')]))
states={n:run(['systemctl','is-active','la-plata-it-monitor-pilot'+n]) for n in ['.service','-guard.timer','-backup.timer']}
settings=m.settings();unchanged=settings==before['settings'];protected=m.protected()==before['protected'];foreign=m.foreign_nft()==before['foreignNft']
historical=m.pg("SELECT jsonb_build_object('count',count(*)) FROM checks WHERE id<="+str(int(cut['max_check_id'])))['count']==cut['checks']
resources=run(['systemctl','show','la-plata-it-monitor-pilot.service','-p','CPUQuotaPerSecUSec,MemoryCurrent,MemoryMax,TasksCurrent,TasksMax,IOReadBandwidthMax,IOWriteBandwidthMax'])
guard=run(['systemctl','show','la-plata-it-monitor-pilot-guard.service','-p','Result,ExecMainStatus'])
healthy=health.get('ready') is True and health.get('tlsVerified') is True and health.get('scheduler_status')=='active' and all(x=='active' for x in states.values()) and unchanged and protected and foreign and historical and 'Result=success' in guard and 'ExecMainStatus=0' in guard
result={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'healthy':healthy,'health':health,'states':states,'guard':guard,'settingsUnchanged':unchanged,'protectedServicesUnchanged':protected,'foreignNftUnchanged':foreign,'historicalChecksPreserved':historical,'resources':resources,'migrations':len(settings['migrations'])}
(ROOT/'FINAL-SERVICE.json').write_text(json.dumps(result,indent=2)+'\n');(ROOT/'FINAL-SERVICE.json').chmod(0o600)
print(json.dumps(result),flush=True)
if not healthy:raise RuntimeError('critical_final_validation_failed')
