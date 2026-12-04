"""Read-only export of manifest-listed program code. Never reads /etc secrets or SQL."""
import os,pathlib,json,hashlib,stat,base64,gzip
P=pathlib.Path; root=P('/opt/la-plata-it-monitor-pilot')
def require(ok,reason):
 if not ok:raise RuntimeError(reason)
require(os.getuid()==0,'root_read_required')
d=json.loads((root/'deployment.json').read_text()); ident=d['id']
require(len(ident)==25 and '/' not in ident,'release_id')
release=root/'releases'/ident
require((root/'current').resolve()==release,'selector')
m=json.loads((root/'manifests'/(ident+'.json')).read_text())
require(m['id']==ident and 0<len(m['files'])<=5000,'manifest')
content={};total=0
for row in m['files']:
 name=row['file'];parts=P(name).parts
 require(parts[0] in ('release','linux') and not any(x in ('.','..','') for x in parts),'path')
 require(not any(x.startswith('.env') for x in parts) and not name.endswith(('.key','.pem','.dpapi','.pfx','.pgpass')),'sensitive_file_not_exportable')
 f=(release if parts[0]=='release' else root/'tools').joinpath(*parts[1:])
 require(not f.is_symlink() and f.is_file() and f.stat().st_uid==0 and not f.stat().st_mode&0o022,'file_permissions')
 total+=f.stat().st_size;require(total<=32*1024*1024,'export_limit')
 b=f.read_bytes();require(hashlib.sha256(b).hexdigest()==row['sha256'],'manifest_file_changed')
 content[name]=base64.b64encode(b).decode()
result={'readOnly':True,'secretsExported':False,'sqlQueries':0,'dvrRequests':0,'remoteFilesCreated':0,'deployment':d,'manifest':m,'content':content}
packed=gzip.compress(json.dumps(result,separators=(',',':')).encode(),mtime=0)
print('BASELINE_BEGIN=019020',flush=True)
print('BASELINE_DATA='+base64.b64encode(packed).decode(),flush=True)
print('BASELINE_SHA256='+hashlib.sha256(packed).hexdigest(),flush=True)
print('BASELINE_END=019020',flush=True)
