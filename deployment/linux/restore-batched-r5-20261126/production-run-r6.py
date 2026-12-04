"""Authorized production steps; never bypass package/evidence/guardian checks."""
import pathlib,os,sys,json,subprocess,hashlib,zipfile,stat,shutil,socket,datetime
P=pathlib.Path
ROOT=P('/var/lib/la-plata-it-monitor-pilot')
STAGE=ROOT/'staging/phase1-batched-20261126-r6'
WORK=ROOT/'monitoring-update-019-020'
UPLOAD=P('/home/lpsupp/laplata-phase1-batched-20261126')
ARCHIVE='la-plata-linux-phase11-019-020-20261126-r6.zip'
SHA='42d76de6ba95b3980535eec3da29fa7c18194f8f4716f2e6e9245931e82329bf'
MANIFEST='710d2aff7d4718828237c9642bbf4b9c49d274d561cbe3aba44a971250cff82e'
def need(ok,why):
 if not ok:raise RuntimeError(why)
def sha(p):
 with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def secure(p):
 for f in [p,*p.parents]:
  s=f.lstat();need(not stat.S_ISLNK(s.st_mode) and s.st_uid==0 and not s.st_mode&0o022,'unprotected_root_path')
def run(a,timeout=1800):
 r=subprocess.run(list(map(str,a)),capture_output=True,text=True,timeout=timeout,
                  env={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8'})
 need(r.returncode==0,'protected_step_failed:'+P(a[0]).name+':'+r.stderr[-1200:])
 return r.stdout.strip()
def updater(action,*extra):return json.loads(run(['/usr/bin/node',STAGE/'updater.cjs',action,'--manifest-sha256='+MANIFEST,*extra],2400))
def main():
 need(os.getuid()==0 and socket.gethostname()!='monitor-phase11-lab','explicit_production_root_required')
 need(len(sys.argv)==2 and sys.argv[1] in ('stage','prepare','restore','apply'),'explicit_step_required')
 action=sys.argv[1];result={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'action':action}
 if action=='stage':
  need(not STAGE.exists(),'fresh_staging_required');secure(STAGE.parent)
  upload=UPLOAD/ARCHIVE;need(upload.is_file() and not upload.is_symlink() and sha(upload)==SHA,'uploaded_archive_mismatch')
  STAGE.mkdir(mode=0o700)
  # Copy verified bytes first; extraction never depends on a mutable user file.
  saved=STAGE.parent/(ARCHIVE+'.root-copy')
  need(not saved.exists(),'archive_copy_already_exists')
  with upload.open('rb') as source,saved.open('xb') as dest:
   os.fchmod(dest.fileno(),0o600);shutil.copyfileobj(source,dest,65536)
  need(sha(saved)==SHA,'archive_copy_checksum_mismatch')
  with zipfile.ZipFile(saved) as z:
   items=z.infolist();names=[i.filename for i in items]
   need(len(items)==905 and len(names)==len(set(names)) and sum(i.file_size for i in items)<100*1024**2,'archive_shape_invalid')
   for i in items:
    parts=P(i.filename).parts
    need(parts and not i.filename.startswith('/') and '\\' not in i.filename and ':' not in i.filename
         and all(x not in ('','.','..') for x in parts) and not stat.S_ISLNK(i.external_attr>>16),'archive_path_invalid')
    target=STAGE/i.filename;target.parent.mkdir(parents=True,exist_ok=True,mode=0o755)
    with z.open(i) as source,target.open('xb') as dest:
     os.fchmod(dest.fileno(),0o644);shutil.copyfileobj(source,dest,65536)
  need(sha(STAGE/'MANIFEST.json')==MANIFEST,'external_manifest_mismatch')
  run(['/usr/bin/node','-e',"require(process.argv[1]).verify(process.argv[2],process.argv[3]);",STAGE/'package.cjs',STAGE,MANIFEST])
  result.update(archiveSha256=SHA,manifestSha256=MANIFEST,preflight=updater('preflight'),backendStopped=False)
 else:
  secure(STAGE);need(sha(STAGE/'MANIFEST.json')==MANIFEST,'manifest_changed')
  if action=='prepare':result['result']=updater('prepare')
  elif action=='restore':
   result['result']=json.loads(run(['/usr/bin/python3',STAGE/'restore-proof.py','--run'],5700))
  elif action=='apply':
   # The native evidence is copied separately only after its external SHA has
   # been checked by the authorized operator. Updater validates all bindings.
   result['result']=updater('apply','--confirm=UPDATE_MONITOR_SCHEMA_019_020')
  result['backendCurrentlyStopped']=False
 evidence=ROOT/('phase1-batched-'+action+'-20261126-r6.json')
 need(not evidence.exists(),'step_evidence_already_exists')
 with evidence.open('x') as f:
  os.fchmod(f.fileno(),0o600);json.dump(result,f,indent=2);f.write('\n')
 print(json.dumps(result),flush=True)
if __name__=='__main__':main()
