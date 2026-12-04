# Appended to the read-only audit before JSON serialization. No token is exported.
import ssl,urllib.request,stat
ready={'admin':{},'backup':{}}
def protected(p):
 for f in [p,*p.parents]:
  s=f.lstat()
  if stat.S_ISLNK(s.st_mode) or s.st_uid!=0 or s.st_mode&0o022:raise RuntimeError('unprotected_admin_path')
try:
 op=P('/etc/la-plata-it-monitor-pilot/admin/operator.json');protected(op)
 ca=P('/etc/la-plata-it-monitor-pilot/private/backend-ca.pem');protected(ca)
 token=json.loads(op.read_text())['token'];context=ssl.create_default_context(cafile=str(ca));context.minimum_version=ssl.TLSVersion.TLSv1_2
 opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),urllib.request.HTTPSHandler(context=context))
 def get(url):
  req=urllib.request.Request('https://10.0.111.140:9443'+url,headers={'Authorization':'Bearer '+token,'Accept':'application/json'},method='GET')
  with opener.open(req,timeout=8) as r:
   data=r.read(262145)
   if len(data)>262144:raise RuntimeError('response_limit')
   return json.loads(data),r.headers.get('ETag')
 v,_=get('/api/inventory/access');ready['admin']={'authenticated':v.get('authenticated') is True,'writeEnabled':v.get('write_enabled') is True,'tlsVerified':True,'tokenExported':False}
 ready['targets']=[]
 for device in ['5','11']:
  data,tag=get('/api/monitoring/devices/'+device);m=data['monitoring'];ready['targets'].append({k:m.get(k) for k in ['device_id','branch_number','interval_seconds','check_method','device_enabled','branch_enabled','lifecycle_status','next_due_at']});ready['targets'][-1]['conditionalETagPresent']=bool(tag)
 token=''
except Exception:ready['admin']['error']='readonly_admin_https_verification_failed'
try:
 folder=P('/var/backups/la-plata-it-monitor-pilot');files=[f for f in folder.glob('*.dump.cms') if f.is_file() and not f.is_symlink()]
 latest=max(files,key=lambda p:p.stat().st_mtime);st=latest.stat();h=hashlib.sha256()
 if st.st_size>1024**3:raise RuntimeError('backup_hash_size_limit')
 with latest.open('rb') as f:
  while True:
   block=f.read(1048576)
   if not block:break
   h.update(block)
 fmt=subprocess.run(['/usr/bin/openssl','cms','-cmsout','-inform','DER','-in',str(latest),'-noout'],capture_output=True,timeout=15)
 ready['backup']={'file':latest.name,'bytes':st.st_size,'sha256':h.hexdigest(),'cmsEnvelopeValid':fmt.returncode==0,'ageHours':(NOW.timestamp()-st.st_mtime)/3600,'rootOwned':st.st_uid==0,'otherAccess':bool(st.st_mode&0o007),'restoredDuringThisAudit':False}
 ready['backupUnit']=dict(l.split('=',1) for l in run(['/usr/bin/systemctl','show','la-plata-it-monitor-pilot-backup.service','-p','Result,ExecMainStatus,ExecMainExitTimestamp']).splitlines() if '=' in l)
except Exception:ready['backup']['error']='backup_readonly_verification_failed'
result['pilotReadiness']=ready
