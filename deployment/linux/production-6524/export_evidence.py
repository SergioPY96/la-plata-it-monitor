import pathlib,hashlib,json,zipfile,os,pwd
R=pathlib.Path('/opt/la-plata-it-monitor-pilot');W=R/'validation-6524';UP=pathlib.Path('/home/lpsupp/production-6524-upload')
allowed=['NATIVE.json','GRANT.json','NETWORK.json','RESTART.json','REVOCATION.json','INTEGRITY-FAILURE.json','PERSISTENCE.json','RECOVERY.json','RESOURCES.json','BACKUPS.json','FINAL.json','server-api.json','CONFIGURATION-CHANGES.json','events.jsonl','native-tests.tap']
files={}
for name in allowed:
 p=W/name;assert p.is_file() and not p.is_symlink();assert p.stat().st_size<200000;files[name]=p.read_bytes()
audit=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/logs/authorization-audit.jsonl').read_bytes();rows=[json.loads(x) for x in audit.decode().splitlines()];assert len(rows)==6 and all(set(x)<=set(['at','action','actor','id','revision','reference','state','event']) for x in rows);files['authorization-audit.jsonl']=audit
receipt={'files':[{'file':n,'sha256':hashlib.sha256(b).hexdigest(),'bytes':len(b)} for n,b in files.items()]};files['MANIFEST.json']=json.dumps(receipt,indent=2).encode()
z=UP/'evidence-6524.zip';assert not z.exists()
with zipfile.ZipFile(z,'x',compression=zipfile.ZIP_DEFLATED) as archive:
 for name,data in files.items():archive.writestr(name,data)
os.chmod(z,0o600);account=pwd.getpwnam('lpsupp');os.chown(z,account.pw_uid,account.pw_gid)
print(json.dumps({'file':str(z),'sha256':hashlib.sha256(z.read_bytes()).hexdigest(),'entries':len(files),'secretsIncluded':False}))
