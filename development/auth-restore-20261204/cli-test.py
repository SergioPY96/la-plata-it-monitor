"""Root/TTY integration on the fixed QEMU fixture. Never prints secret input."""
import os, pathlib, socket, subprocess, json, hashlib, secrets, pty, select, time, signal
assert os.getuid()==0 and socket.gethostname()=='monitor-phase11-lab'
assert pathlib.Path('/sys/class/dmi/id/sys_vendor').read_text().strip()=='QEMU'
base=pathlib.Path('/opt/laplata-auth-dr-lab');stage=base/'development/auth-restore-20261204';material=pathlib.Path('/var/lib/laplata-auth-dr-material');fence=pathlib.Path('/var/lib/laplata-auth-dr-fence-lab')
pin=hashlib.file_digest((base/'TOOL-MANIFEST.json').open('rb'),'sha256').hexdigest()
cmd=['/usr/bin/node',str(stage/'restore-cli.cjs')];service='laplata-auth-dr-startup-lab.service';results=[]
def cli(action,extra=None):return subprocess.run(cmd+[action,'--manifest-sha256='+pin]+([] if extra is None else [extra]),capture_output=True,text=True,timeout=120)
def tty(action,answers,extra=None):
    pid,fd=pty.fork()
    if pid==0:os.execv(cmd[0],cmd+[action,'--manifest-sha256='+pin]+([] if extra is None else [extra]))
    output=b'';index=0;end=time.monotonic()+180;status=None
    try:
        while time.monotonic()<end:
            ready,_,_=select.select([fd],[],[],0.2)
            if ready:
                try:data=os.read(fd,4096)
                except OSError:break
                if not data:break
                output+=data
                if len(output)>65536:raise AssertionError('TTY_OUTPUT_LIMIT')
                if index<len(answers) and answers[index][0].encode() in output:
                    os.write(fd,answers[index][1].encode()+b'\r');index+=1
            done,state=os.waitpid(pid,os.WNOHANG)
            if done:status=os.waitstatus_to_exitcode(state);break
        if status is None:
            done,state=os.waitpid(pid,os.WNOHANG)
            if not done:os.kill(pid,signal.SIGTERM);os.waitpid(pid,0);raise AssertionError('TTY_TIMEOUT')
            status=os.waitstatus_to_exitcode(state)
        for _,value in answers:assert value.encode() not in output,'SECRET_ECHO'
        return status,output.decode(errors='replace')
    finally:os.close(fd)
def state():return subprocess.run(['/usr/bin/systemctl','show',service,'-p','ActiveState','--value'],capture_output=True,text=True).stdout.strip()
def backend():
    subprocess.run(['/usr/bin/systemctl','reset-failed',service],capture_output=True)
    args=['/usr/bin/systemd-run','--unit='+service,'--property=ExecStartPre='+ ' '.join(cmd+['gate','--manifest-sha256='+pin]),'/usr/bin/sleep','300']
    r=subprocess.run(args,capture_output=True,text=True)
    if r.returncode:subprocess.run(['/usr/bin/systemctl','start','--no-block',service],capture_output=True)
    for _ in range(240):
        s=state()
        if s in ['active','failed']:return s
        time.sleep(.25)
    raise AssertionError('SERVICE_START_TIMEOUT')
def checked(name):results.append(name)
try:
    r=subprocess.run(cmd+['gate','--manifest-sha256='+'0'*64],capture_output=True,text=True);assert r.returncode!=0 and 'TOOL_MANIFEST_REQUIRED' in r.stderr;checked('external manifest pin cannot be bypassed')
    r=cli('prepare');assert r.returncode!=0 and 'PROTECTED_TTY_REQUIRED' in r.stderr;checked('noninteractive password provisioning rejected')
    assert backend()=='failed';checked('actual systemd ExecStartPre blocks a historically restored database')
    sha=hashlib.file_digest((material/'historical.dump.cms').open('rb'),'sha256').hexdigest()
    pending=json.loads((fence/'fence.json').read_text())
    if pending['phase']=='active':rc,out=tty('begin',[],extra='--backup-sha256='+sha)
    else:
        assert pending['phase']=='quarantined' and pending['backupSha256']==sha
        rc,out=tty('retry',[])
    assert rc==0,'BEGIN_OR_RETRY_FAILED';assert cli('gate').returncode!=0;checked('protected begin/retry binds real ciphertext and keeps interrupted recovery closed')
    password='CLI fake '+secrets.token_urlsafe(32)
    rc,out=tty('prepare',[('Nueva contrasena de recuperacion: ',password),('Repita la contrasena: ',password)]);assert rc==0,'PREPARE_FAILED';checked('protected root TTY prepares fresh password and encrypted codes without echo')
    value=json.loads((fence/'fence.json').read_text());cms=fence/'deliveries'/(value['generation']+'.cms')
    r=subprocess.run(['/usr/bin/openssl','cms','-decrypt','-binary','-inform','DER','-in',str(cms),'-recip',str(material/'recovery.pem'),'-inkey',str(material/'recovery.key')],capture_output=True);assert r.returncode==0;packet=json.loads(r.stdout);ack=packet['custody_ack'];assert len(packet['codes'])==8
    # Lab-only stand-in for the future protected, re-attested service configuration rotation.
    anchors=json.loads((material/'anchors.json').read_text());anchors['legacyHash']=hashlib.sha256(secrets.token_bytes(32)).hexdigest();tmp=material/'anchors.json.next';fd=os.open(tmp,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600);os.write(fd,json.dumps(anchors).encode());os.fsync(fd);os.close(fd);tmp.replace(material/'anchors.json');d=os.open(material,os.O_RDONLY|os.O_DIRECTORY);os.fsync(d);os.close(d)
    rc,out=tty('activate',[('Acuse de custodia (oculto): ',ack)]);assert rc==0,'ACTIVATE_FAILED';assert cli('gate').returncode==0;checked('custody activation releases only the matching generation after fake legacy rotation')
    assert backend()=='active';checked('actual systemd starts the backend stand-in only after recovery proof')
    # Controlled metadata fault tests the independent guard, including old-code rollback.
    subprocess.run(['/usr/sbin/runuser','-u','postgres','--','/usr/bin/psql','-Xq','-v','ON_ERROR_STOP=1','-d','laplata_auth_dr_lab','-c',"COMMENT ON SCHEMA monitor_auth IS '{}';"],check=True,capture_output=True)
    assert cli('guard').returncode!=0 and state()!='active';checked('independent guard stops only the fixture service on generation mismatch')
    (material/'CLI-RESULT.json').write_text(json.dumps({'passed':len(results),'failed':0,'tests':results,'rootTty':True,'actualSystemd':True,'actualR11GuardianUsed':True,'productionModified':False,'productionAdapterImplemented':False,'fakeRotationOnly':True},indent=2))
    print(json.dumps({'passed':len(results),'failed':0,'secretsPrinted':False,'productionModified':False}))
finally:subprocess.run(['/usr/bin/systemctl','stop',service],capture_output=True)
