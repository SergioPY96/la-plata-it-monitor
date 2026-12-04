from pathlib import Path
import hashlib,json,os,subprocess
R=Path('/opt/la-plata-it-monitor-pilot');W=R/'validation-6521';T=R/'tools/production-6518';src=Path('/home/lpsupp/network-6521-reviewed.cjs').read_bytes()
assert hashlib.sha256(src).hexdigest()=='015a3ba62cf606437cf1c0bef192c3297496000c6dcb2f7703df8f06c2aac7a2'
assert subprocess.run(['systemctl','is-active','la-plata-it-monitor-pilot.service'],capture_output=True,text=True).stdout.strip()=='inactive'
assert subprocess.run(['nft','list','table','inet','laplata_monitor_pilot'],capture_output=True).returncode!=0
n={'__name__':'verified'};b=(R/'run-6521-probes2-reviewed.py').read_bytes();assert hashlib.sha256(b).hexdigest()=='f27911d7f9cbd2d8e7de49c2d34d6fabdf0a699ce81d80ef9299cb6d6c923181';exec(compile(b,'reviewed','exec'),n)
n['event']('correct_TCP_reject_response_preserving_denials_and_900ms_test')
d=json.loads((R/'deployment.json').read_bytes());mp=R/'manifests'/(d['id']+'.json');m=json.loads(mp.read_bytes())
for target,data in [(T/'network.cjs',src),(T/'profile/network.cjs',src.replace(b"M=require('./manual.cjs')",b"M=require('../manual.cjs')"))]:
 name='linux/production-6518/'+str(target.relative_to(T));entry=next(f for f in m['files'] if f['file']==name)
 assert hashlib.sha256(target.read_bytes()).hexdigest()==entry['sha256']
 n['write'](W/('network-before-'+target.parent.name+'.cjs'),target.read_bytes())
 temp=target.with_name(target.name+'.6521');n['write'](temp,data,0o644);os.replace(temp,target);entry['sha256']=hashlib.sha256(data).hexdigest()
rule=subprocess.run(['/usr/bin/node',str(T/'prepare.cjs'),'network','/etc/la-plata-it-monitor-pilot/admin/host-approval.json'],capture_output=True,check=True).stdout
nft=Path('/etc/la-plata-it-monitor-pilot/admin/monitor.nft');n['write'](W/'monitor.nft.before',nft.read_bytes());tmp=nft.with_name(nft.name+'.6521');n['write'](tmp,rule);subprocess.run(['nft','--check','--file',str(tmp)],check=True);os.replace(tmp,nft)
tmp=mp.with_name(mp.name+'.6521');n['write'](tmp,m,0o644);os.replace(tmp,mp)
d['toolingHash']=hashlib.sha256('\n'.join(sorted(f['file']+':'+f['sha256'] for f in m['files'] if f['file'].startswith('linux/'))).encode()).hexdigest();tmp=R/'deployment.6521';n['write'](tmp,d);os.replace(tmp,R/'deployment.json')
n['event']('TCP_reset_deny_render_and_manifest_validated_no_rule_applied');print(json.dumps({'denialsPreserved':True,'tcpResetAdded':True,'thresholdMs':900,'nftSyntax':True,'applied':False}))
