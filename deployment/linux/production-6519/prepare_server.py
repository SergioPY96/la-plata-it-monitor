"""6.5.19: preparación acotada. No instala unidades, servicios, SQL o reglas de red."""
import os, sys, io, json, zipfile, hashlib, stat, pathlib, subprocess, shutil, pwd, datetime
SHA='b3c15ddf4774ca1a6ada8474f26906069b198259dc0bbada12ef3800e086a8f8'
UPLOAD=pathlib.Path('/home/lpsupp/la-plata-6519-upload')
ZIP=UPLOAD/'la-plata-linux-6518-r3.zip'
ACCOUNT='laplata-monitor'
VAR=pathlib.Path('/var/lib/la-plata-it-monitor-pilot')
ROOT=pathlib.Path('/opt/la-plata-it-monitor-pilot')
ETC=pathlib.Path('/etc/la-plata-it-monitor-pilot')
BACKUPS=pathlib.Path('/var/backups/la-plata-it-monitor-pilot')
STAGE=VAR/'staging/la-plata-linux-6518-r3'
PREP=ROOT/'preparation-6519'
ENV={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8','SYSTEMD_PAGER':'cat'}
def digest(data): return hashlib.sha256(data).hexdigest()
def run(args, timeout=20, env=None):
    p=subprocess.run(args,env=env or ENV,text=True,capture_output=True,timeout=timeout)
    return {'code':p.returncode,'stdout':p.stdout.strip(),'stderr':p.stderr.strip()}
def valid_name(name):
    import re
    return bool(re.fullmatch(r'(manifest\.json|(release|linux)/[A-Za-z0-9_@.+/=-]+)',name)) and all(x not in ('','.','..') for x in name.split('/'))
def metadata(m):
    return m.get('deploymentStage')=='6.5.18' and m.get('applicationStage')=='6.5.16' and all(m.get(k) is False for k in ('installationApproved','monitoringEnabled','realPilotApproved')) and m.get('nativeValidation')=='pending'
def inspect(data):
    if digest(data)!=SHA: raise ValueError('zip_sha_mismatch')
    z=zipfile.ZipFile(io.BytesIO(data)); names=[e.filename for e in z.infolist()]
    if len(names)!=908 or len(set(names))!=len(names): raise ValueError('zip_inventory')
    for e in z.infolist():
        if not valid_name(e.filename) or stat.S_ISLNK(e.external_attr>>16) or e.flag_bits&1 or e.is_dir(): raise ValueError('zip_path_or_link')
    if sum(e.file_size for e in z.infolist())>20*1024**2: raise ValueError('zip_size')
    m=json.loads(z.read('manifest.json'))
    if not metadata(m) or len(m['files'])!=907: raise ValueError('manifest_metadata')
    expected={f['file']:f['sha256'] for f in m['files']}
    if len(expected)!=907 or set(names)!=(set(expected)|{'manifest.json'}): raise ValueError('manifest_inventory')
    for name,sha in expected.items():
        if digest(z.read(name))!=sha: raise ValueError('payload_hash')
    return z,m

def self_test(data):
    for bad in ('../etc/shadow','/etc/passwd','linux/../bad','linux//bad','C:/bad','linux\\bad','linux/a b'):
        if valid_name(bad): raise AssertionError('path_guard')
    if 'laplata-monitor-pilot'.replace('laplata-monitor-pilot',ACCOUNT)!=ACCOUNT: raise AssertionError('account_mapping')
    z,m=inspect(data)
    for key in ('installationApproved','monitoringEnabled','realPilotApproved'):
        if metadata(dict(m,**{key:True})): raise AssertionError('approval_guard')
    try: inspect(data+b'changed')
    except ValueError: pass
    else: raise AssertionError('sha_guard')
    return {'passed':12,'payloadsVerified':len(m['files']),'sha256':SHA}

def secure_directory(path, mode=0o755, gid=0):
    if path.exists() or path.is_symlink(): raise ValueError('path_collision:'+str(path))
    path.mkdir(mode=mode);os.chmod(path,mode);os.chown(path,0,gid)
def write_new(path, data, mode=0o644):
    if isinstance(data,str): data=data.encode('utf-8')
    with open(path,'xb') as f: f.write(data)
    os.chmod(path,mode);os.chown(path,0,0)
def hash_tree(base):
    result={}
    if not base.exists(): return result
    for p in sorted(base.rglob('*')):
        if p.is_symlink(): result[str(p)]='link:'+os.readlink(p)
        elif p.is_file(): result[str(p)]=digest(p.read_bytes())
    return result

def baseline():
    configs={}
    for base in ('/etc/nginx','/etc/postgresql','/etc/ssh/sshd_config.d','/etc/systemd/system'):
        for p in pathlib.Path(base).rglob('*') if pathlib.Path(base).exists() else []:
            if p.is_symlink(): configs[str(p)]='link:'+os.readlink(p)
            elif p.is_file() and (p.suffix in ('.conf','.service','.timer','.socket','.slice','.target') or 'sites-enabled' in p.parts or 'sites-available' in p.parts): configs[str(p)]=digest(p.read_bytes())
    p=pathlib.Path('/etc/ssh/sshd_config')
    if p.exists(): configs[str(p)]=digest(p.read_bytes())
    nft=run(['/usr/sbin/nft','-j','-nn','list','ruleset'])
    if nft['code']!=0: raise ValueError('cannot_read_nft_baseline')
    def clean(x):
        if isinstance(x,list): return [clean(v) for v in x]
        if isinstance(x,dict): return {k:clean(v) for k,v in x.items() if k not in ('handle','packets','bytes')}
        return x
    rules=json.loads(nft['stdout']); rules['nftables']=[v for v in rules['nftables'] if 'metainfo' not in v]
    route=run(['/usr/sbin/ip','-j','route','show','table','all'])
    if route['code']!=0: raise ValueError('cannot_read_routes')
    services={name:run(['/usr/bin/systemctl','show',name,'--property=ActiveState,SubState,UnitFileState,FragmentPath'])['stdout'] for name in ('postgresql.service','nginx.service','ssh.service','lp-soporte-backend.service','la-plata-it-monitor-pilot.service')}
    return {'configurationHashes':configs,'nftHash':digest(json.dumps(clean(rules),sort_keys=True).encode()),'routeHash':digest(route['stdout'].encode()),'services':services}

def prepare(data):
    if sys.platform!='linux' or os.geteuid()!=0: raise ValueError('linux_root_required')
    addr=run(['/usr/sbin/ip','-j','-4','addr','show'])
    if not any(v.get('local')=='10.0.111.140' for row in json.loads(addr['stdout']) for v in row.get('addr_info',[])): raise ValueError('wrong_server')
    z,m=inspect(data)
    if shutil.disk_usage('/').free<56*1024**3: raise ValueError('storage_requirement')
    if not run(['/usr/bin/node','--version'])['stdout'].startswith('v24.'): raise ValueError('node24_required')
    for root in (VAR,ROOT,ETC,BACKUPS):
        if root.exists() or root.is_symlink(): raise ValueError('existing_preparation:'+str(root))
        parent=root.parent
        while str(parent)!='/':
            st=parent.lstat()
            if stat.S_ISLNK(st.st_mode) or st.st_uid!=0 or st.st_mode&0o022: raise ValueError('unsafe_parent')
            parent=parent.parent
    if run(['/usr/bin/getent','passwd',ACCOUNT])['code']==0 or run(['/usr/bin/getent','group',ACCOUNT])['code']==0: raise ValueError('account_already_exists')
    if run(['/usr/bin/systemctl','show','la-plata-it-monitor-pilot.service','--property=FragmentPath','--value'])['stdout']: raise ValueError('pilot_unit_already_installed')
    before=baseline()
    created=run(['/usr/sbin/useradd','--system','--user-group','--no-create-home','--home-dir','/nonexistent','--shell','/usr/sbin/nologin',ACCOUNT])
    if created['code']!=0: raise ValueError('account_creation_failed')
    account=pwd.getpwnam(ACCOUNT);gid=account.pw_gid
    if account.pw_uid==0 or account.pw_shell!='/usr/sbin/nologin': raise ValueError('account_not_restricted')
    os.umask(0o077)
    secure_directory(VAR);secure_directory(VAR/'staging',0o700);secure_directory(STAGE,0o700)
    write_new(VAR/'staging/la-plata-linux-6518-r3.zip',data,0o600)
    write_new(VAR/'staging/la-plata-linux-6518-r3.zip.sha256',SHA+'  la-plata-linux-6518-r3.zip\n',0o600)
    for name in sorted(z.namelist(),key=lambda n:(len(pathlib.PurePosixPath(n).parts),n)):
        p=STAGE/name
        missing=[];parent=p.parent
        while parent!=STAGE and not parent.exists(): missing.append(parent);parent=parent.parent
        for directory in reversed(missing): secure_directory(directory)
        write_new(p,z.read(name))
    verifier=run(['/usr/bin/node',str(STAGE/'linux/production-6518/verify.cjs'),str(STAGE)])
    if verifier['code']!=0: raise ValueError('root_staged_bundle_not_verified')
    secure_directory(ROOT);secure_directory(PREP,0o750,gid)
    shutil.copytree(STAGE/'release',PREP/'release')
    shutil.copytree(STAGE/'linux',PREP/'tools-review')
    for base in (PREP/'release',PREP/'tools-review'):
        for p in [base]+list(base.rglob('*')):
            if p.is_symlink(): raise ValueError('unexpected_link')
            os.chmod(p,0o755 if p.is_dir() else 0o644);os.chown(p,0,0)
    changes=[]
    for p in sorted((PREP/'tools-review').rglob('*')):
        if p.is_file():
            original=p.read_bytes();derived=original.replace(b'laplata-monitor-pilot',ACCOUNT.encode())
            if original!=derived:
                p.write_bytes(derived);os.chmod(p,0o644)
                changes.append({'file':str(p.relative_to(PREP)),'originalSha256':digest(original),'preparedSha256':digest(derived),'reason':'Cuenta Linux autorizada laplata-monitor; no cambia rutas, DB ni servicio piloto'})
    units=PREP/'units-review';shutil.copytree(PREP/'tools-review/production-6518/profile/units',units)
    secure_directory(ETC);secure_directory(ETC/'private',0o750,gid);secure_directory(ETC/'admin',0o700);secure_directory(ETC/'configuration-review',0o750,gid)
    for f in (STAGE/'linux/production-6518/templates').iterdir():
        if f.is_file(): write_new(ETC/'configuration-review'/(f.name+'.pending'),f.read_bytes().replace(b'laplata-monitor-pilot',ACCOUNT.encode()),0o640);os.chown(ETC/'configuration-review'/(f.name+'.pending'),0,gid)
    write_new(ETC/'configuration-review/pilot.json.pending',(STAGE/'linux/production-6518/pilot.json.template').read_bytes(),0o640);os.chown(ETC/'configuration-review/pilot.json.pending',0,gid)
    write_new(ETC/'configuration-review/NOT-CONFIGURED.txt','Solo revisión. No hay contraseñas, claves AES/TLS, token o aprobación. No iniciar backend.\n',0o640)
    secure_directory(VAR/'logs',0o750,gid);secure_directory(BACKUPS,0o700)
    units_to_check=[str(p) for p in sorted(units.iterdir()) if p.suffix in ('.service','.timer','.slice')]
    environment=dict(ENV,SYSTEMD_UNIT_PATH=str(units)+':/etc/systemd/system:/run/systemd/system:/usr/lib/systemd/system:/lib/systemd/system')
    verification=run(['/usr/bin/systemd-analyze','--generators=no','--man=no','verify']+units_to_check,env=environment,timeout=30)
    write_new(PREP/'systemd-validation.txt',verification['stderr']+'\n',0o640)
    deps=run(['/usr/sbin/runuser','-u',ACCOUNT,'--','/usr/bin/node','--input-type=commonjs','-e',"const r=require('node:module').createRequire('"+str(PREP/'release/package.json')+"');console.log(JSON.stringify({express:typeof r('express'),pg:typeof r('pg').Pool,dotenv:typeof r('dotenv').parse,xml:typeof r('fast-xml-parser').XMLParser}));"],timeout=20)
    if deps['code']!=0: raise ValueError('prepared_dependencies_not_readable')
    permissions={
        'canReadPreparedBackend':run(['/usr/sbin/runuser','-u',ACCOUNT,'--','/usr/bin/test','-r',str(PREP/'release/package.json')])['code']==0,
        'canWritePreparedBackend':run(['/usr/sbin/runuser','-u',ACCOUNT,'--','/usr/bin/test','-w',str(PREP/'release/package.json')])['code']==0,
        'canTraverseAdmin':run(['/usr/sbin/runuser','-u',ACCOUNT,'--','/usr/bin/test','-x',str(ETC/'admin')])['code']==0}
    if not permissions['canReadPreparedBackend'] or permissions['canWritePreparedBackend'] or permissions['canTraverseAdmin']: raise ValueError('service_account_permissions')
    after=baseline()
    invariants={key:before[key]==after[key] for key in before}
    report={'stage':'6.5.19','atUtc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'packageSha256':SHA,'bundleId':m['id'],'payloadFiles':len(m['files']),'nativeBundleVerified':json.loads(verifier['stdout']),'account':{'name':ACCOUNT,'uid':account.pw_uid,'gid':gid,'shell':account.pw_shell,'home':account.pw_dir,'passwordStatus':run(['/usr/bin/passwd','-S',ACCOUNT])['stdout'].split()[1]},'directories':[{'path':str(p),'mode':oct(stat.S_IMODE(p.stat().st_mode)),'uid':p.stat().st_uid,'gid':p.stat().st_gid} for p in (VAR,VAR/'staging',STAGE,ROOT,PREP,ETC,ETC/'private',ETC/'admin',ETC/'configuration-review',VAR/'logs',BACKUPS)],'accountOverlay':changes,'permissions':permissions,'dependencyImports':json.loads(deps['stdout']),'unitSyntax':{'exitCode':verification['code'],'passed':verification['code']==0,'units':units_to_check,'messages':verification['stderr'].splitlines()[:40]},'versions':{name:run(args)['stdout'] for name,args in {'node':['/usr/bin/node','--version'],'npm':['/usr/bin/npm','--version'],'psqlClient':['/usr/bin/psql','--version'],'nft':['/usr/sbin/nft','--version'],'systemd':['/usr/bin/systemd','--version']}.items()},'before':before,'after':after,'unchanged':invariants,'unitFilesInstalled':False,'daemonReloadExecuted':False,'servicesStarted':False,'databaseConnections':0,'sqlExecuted':False,'nftRulesChanged':False,'dvrConnections':0,'monitoringEnabled':False,'operationalConfigCreated':False,'preparedFilesSha256':hash_tree(PREP),'nextPhaseRequiresAdoption':True}
    write_new(PREP/'PREPARATION-6519.json',json.dumps(report,indent=2),0o600)
    print('PREPARATION6519_BEGIN');print(json.dumps(report));print('PREPARATION6519_END')
    if not all(invariants.values()) or verification['code']!=0: sys.exit(2)

def main():
    if len(sys.argv)!=2 or sys.argv[1] not in ('--inspect','--prepare'): raise ValueError('arguments')
    fd=os.open(ZIP,os.O_RDONLY|getattr(os,'O_NOFOLLOW',0))
    with os.fdopen(fd,'rb') as f:
        if not stat.S_ISREG(os.fstat(f.fileno()).st_mode) or os.fstat(f.fileno()).st_size>5*1024**2: raise ValueError('unsafe_zip')
        data=f.read()
    result=self_test(data)
    if sys.argv[1]=='--inspect': print(json.dumps({'stage':'6.5.19','selfTests':result,'writes':False}));return
    prepare(data)
if __name__=='__main__':
    try: main()
    except Exception as e: print(json.dumps({'stage':'6.5.19','completed':False,'category':type(e).__name__,'reason':str(e)[:240],'automaticCleanup':False}));sys.exit(1)
