import os,sys,pathlib,hashlib,json,subprocess
P=pathlib.Path;ROOT=P('/opt/la-plata-it-monitor-pilot');WORK=ROOT/'provisioning-6520';UPLOAD=P('/home/lpsupp/la-plata-6520-upload');GUARD=ROOT/'tools/production-6518/profile/guard.cjs'
H=lambda b:hashlib.sha256(b).hexdigest()
if os.geteuid()!=0 or sys.platform!='linux':raise RuntimeError('root_required')
original=GUARD.read_bytes();replacement=(UPLOAD/'guard-reviewed.cjs').read_bytes();test=(UPLOAD/'test-guard.cjs').read_bytes()
assert H(original)=='b1b08798e66c6a7b4cc8869a03da1396bd1c36e813adf305004797ec2a48869d'
assert H(replacement)=='97bd2088518d92c36c8e474310efdc7243d4ba19348e9ebc5cde477addf9dc64'
assert H(test)=='ad61794b4c654b7803253cd25eda809edbd7072f7c9cda22a9d62f817387ab45'
script=P('/home/lpsupp/la-plata-6520-upload/provision_server.py').read_bytes();assert H(script)=='91ed768e22ce81e6ad00a315927e51185a88d1c987168b2f1f52a6bdb5e512f9'
n={'__name__':'guardfix6520'};exec(compile(script,'verified-provisioner','exec'),n)
s=n['state']();assert 'guardFix' not in s
manifest=ROOT/'manifests'/(s['phases']['adopt']['releaseId']+'.json');m=json.loads(manifest.read_bytes());entry=next(f for f in m['files'] if f['file']=='linux/production-6518/profile/guard.cjs');assert entry['sha256']==H(original)
assert n['run'](['/usr/bin/systemctl','is-active','la-plata-it-monitor-pilot.service'])['out']=='inactive'
n['event']('reviewed_backup_attestation_fix_preserve_PRIVATE_isolation_before_applying')
n['newfile'](WORK/'guard-before-fix.cjs',original)
tmp=GUARD.with_name('guard.cjs.6520.new');n['newfile'](tmp,replacement,0o644);os.replace(tmp,GUARD)
n['checked'](['/usr/bin/node','--check',str(GUARD)],'guard_syntax')
t=test.decode().replace("path.join(__dirname,'guard-reviewed.cjs')",json.dumps(str(GUARD))).replace('../../../artifacts/la-plata-linux-6518-r3/linux/production-6518/profile/policy.json',str(ROOT/'tools/production-6518/profile/policy.json')).replace('../production-6518/manual.cjs',str(ROOT/'tools/production-6518/manual.cjs'))
n['newfile'](WORK/'guard-regression.test.cjs',t)
result=n['checked'](['/usr/bin/node','--test',str(WORK/'guard-regression.test.cjs')],'guard_regressions',timeout=30);assert '# pass 6' in result and '# fail 0' in result
n['newfile'](WORK/'guard-tests.tap',result)
entry['sha256']=H(replacement);mtmp=manifest.with_name(manifest.name+'.next');n['newfile'](mtmp,json.dumps(m,indent=2),0o644);os.replace(mtmp,manifest)
d=json.loads((ROOT/'deployment.json').read_bytes());d['toolingHash']=H('\n'.join(sorted(f['file']+':'+f['sha256'] for f in m['files'] if f['file'].startswith('linux/'))).encode());n['atomic_json'](ROOT/'deployment.json',d)
s['guardFix']={'reason':'Backup validates admin approval; PRIVATE remains inaccessible','beforeSha256':H(original),'afterSha256':H(replacement),'testsPassed':6,'testsFailed':0,'backendPolicyPathUnchanged':True,'unitPrivateIsolationUnchanged':True,'manifestUpdated':True,'backupUnitStarted':False};s['lastUpdated']=n['now']();n['store'](s);n['event']('completed_reviewed_backup_guard_fix_with_six_tests')
print(json.dumps(s['guardFix']))
