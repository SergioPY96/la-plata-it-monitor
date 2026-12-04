"""Render and run the unchanged, previously native-tested observer installer."""
import pathlib,os,json,base64,hashlib,subprocess,datetime
P=pathlib.Path;W=P('/var/lib/la-plata-it-monitor-pilot/pilot-installation-20261201')
assert json.loads((W/'APPLY-RESULT.json').read_text())['exitCode']==0
src=P('/home/lpsupp/monitor-pilot-observer-0103-r3-20261201.zip');dest=W/'observer.zip'
assert src.is_file() and not src.is_symlink() and not dest.exists()
with src.open('rb') as a,dest.open('xb') as b:
 os.chmod(dest,0o600)
 while chunk:=a.read(65536):b.write(chunk)
with dest.open('rb') as f:assert hashlib.file_digest(f,'sha256').hexdigest()=='bada4ba9bd913edcb645dfe545f24765e709e37122cf00a98a8cc77c9e8e027c'
raw=base64.b64decode('__OBSERVER_INSTALLER_BASE64__').decode()
script=raw.replace('__LAB__','False').replace('__ARCHIVE__',str(dest))
assert '__LAB__' not in script and '__ARCHIVE__' not in script
p=W/'install-observer-rendered.py';assert not p.exists();p.write_text(script);os.chmod(p,0o600)
with (W/'OBSERVER-INSTALL.log').open('xb') as log:
 os.chmod(W/'OBSERVER-INSTALL.log',0o600)
 r=subprocess.run(['/usr/bin/python3',str(p)],stdout=log,stderr=subprocess.STDOUT,timeout=180)
out={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'exitCode':r.returncode,'installerTemplateSha256':hashlib.sha256(raw.encode()).hexdigest(),'renderedInstallerSha256':hashlib.sha256(script.encode()).hexdigest(),'renderingOnly':True,'pilotActivated':False}
f=W/'OBSERVER-INSTALL.json';f.write_text(json.dumps(out,indent=2));os.chmod(f,0o600)
assert r.returncode==0,'observer_installation_failed_read_protected_log'
print(json.dumps(out))
