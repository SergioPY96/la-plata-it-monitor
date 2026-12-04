"""Verify the already tested compatible CAS payload and intact real restore receipt."""
import pathlib,json,subprocess,os,base64,hashlib,datetime,stat
P=pathlib.Path;W=P('/var/lib/la-plata-it-monitor-pilot/pilot-installation-20261201')
S=P('/var/lib/la-plata-it-monitor-pilot/staging/backup-stream-production-r4-20261130');C=P('/var/lib/la-plata-it-monitor-pilot/pilot-cas-stream-update-20261130')
assert os.getuid()==0 and not W.exists()
for p in [C,S,W.parent]:
 for q in [p,*p.parents]:
  a=q.lstat();assert a.st_uid==0 and not stat.S_ISLNK(a.st_mode) and not a.st_mode&0o022
W.mkdir(mode=0o700)
native=base64.b64decode('__NATIVE_BASE64__');dst=C/'NATIVE-VERIFIED.json'
if dst.exists():assert dst.read_bytes()==native,'native_receipt_conflict'
else:
 with dst.open('xb') as f:os.chmod(dst,0o600);f.write(native)
code="""const fs=require('fs'),H=require(process.argv[1]),U=require(process.argv[2]);const pin='5d61c9af3d7cf7ffc35359df4e95cec51ac189dd49b9607f0217f2b9a81c3ddc';H.packageCheck('2b6bb98610aa3739515ff68f8e74cc04987baeb427ac4353fa7407622d2dce89');const p=U.preflight(pin),b=JSON.parse(fs.readFileSync(U.WORK+'/BEFORE.json'));if(JSON.stringify(p.deployment)!==JSON.stringify(b.deployment)||JSON.stringify(p.settings)!==JSON.stringify(b.settings))throw Error('prepared_state_changed');U.restoreCheck(b);U.A.unchangedProtections(b);const n=JSON.parse(fs.readFileSync(U.WORK+'/NATIVE-VERIFIED.json'));if(n.packageManifestSha256!==pin||n.updaterSha256!==U.hash(process.argv[2])||!n.passed||!n.isolated||n.productionModified!==false||Date.now()-Date.parse(n.at)>86400000||Date.parse(n.at)>Date.now())throw Error('native_receipt_invalid');fs.writeFileSync(process.argv[3]+'/BEFORE.json',JSON.stringify(p,null,2),{mode:0o600});console.log(JSON.stringify({preflight:true,existingPreparationMatches:true,restoreVerified:true,restoredBackup:b.backup,nativeAt:n.at,health:p.health,deployment:p.deployment,manifestVersion:p.manifest.version}));"""
r=subprocess.run(['/usr/bin/node','-e',code,str(S/'backup-update.cjs'),str(S/'cas/code-update.cjs'),str(W)],capture_output=True,text=True,timeout=180)
assert r.returncode==0,'protected_preflight_failed:'+r.stderr[:300]
v=json.loads(r.stdout);v['at']=datetime.datetime.now(datetime.timezone.utc).isoformat();v['scope']='CAS component only; no intervals, no migrations, no observer activation'
p=W/'PREFLIGHT.json';p.write_text(json.dumps(v,indent=2));os.chmod(p,0o600)
print(json.dumps(v))
