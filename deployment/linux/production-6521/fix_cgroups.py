from pathlib import Path
import hashlib,json,os
R=Path('/opt/la-plata-it-monitor-pilot');W=R/'validation-6521';f=R/'tools/production-6518/profile/limits.cjs';d=json.loads((R/'deployment.json').read_bytes());mp=R/'manifests'/(d['id']+'.json');m=json.loads(mp.read_bytes());e=next(v for v in m['files'] if v['file']=='linux/production-6518/profile/limits.cjs');b=f.read_bytes();assert hashlib.sha256(b).hexdigest()==e['sha256'];assert b'/laplatamonitor-pilot.slice' in b
# Only path strings, not unit names, change. All numeric limit checks remain unchanged.
new=b.replace(b'/laplatamonitor-pilot.slice',b'/laplatamonitor.slice/laplatamonitor-pilot.slice')
def write(p,b,mode=0o600):
 if not isinstance(b,bytes):b=json.dumps(b,indent=2).encode()
 fd=os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,mode);os.write(fd,b);os.close(fd)
write(W/'limits-before-6521.cjs',b);tmp=f.with_name(f.name+'.6521');write(tmp,new,0o644);os.replace(tmp,f);e['sha256']=hashlib.sha256(new).hexdigest();tmp=mp.with_name(mp.name+'.cgroups');write(tmp,m,0o644);os.replace(tmp,mp);d['toolingHash']=hashlib.sha256('\n'.join(sorted(v['file']+':'+v['sha256'] for v in m['files'] if v['file'].startswith('linux/'))).encode()).hexdigest();tmp=R/'deployment.cgroups';write(tmp,d);os.replace(tmp,R/'deployment.json');print(json.dumps({'cgroupPathCorrected':True,'limitsUnchanged':True,'sha256':e['sha256']}))
