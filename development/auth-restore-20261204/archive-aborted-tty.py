import pathlib,os,json,socket,subprocess,stat
assert os.getuid()==0 and socket.gethostname()=='monitor-phase11-lab' and pathlib.Path('/sys/class/dmi/id/sys_vendor').read_text().strip()=='QEMU'
p=pathlib.Path('/run/lock/la-plata-monitor-deploy.lock');s=p.lstat();v=json.loads(p.read_text());assert s.st_uid==0 and stat.S_IMODE(s.st_mode)==0o600 and v['operation']=='historical-auth-restore'
proc=pathlib.Path('/proc')/str(v['pid'])
if proc.exists():assert 'laplata-auth-dr-cli-tests.service' in (proc/'cgroup').read_text()
subprocess.run(['/usr/bin/systemctl','stop','laplata-auth-dr-cli-tests.service'],check=True,timeout=90)
assert not proc.exists()
state=json.loads(pathlib.Path('/var/lib/laplata-auth-dr-fence-lab/fence.json').read_text());assert state['phase'] in ['quarantined','prepared']
assert p.lstat().st_ino==s.st_ino and p.lstat().st_mtime_ns==s.st_mtime_ns
target=pathlib.Path('/var/lib/laplata-auth-dr-material/aborted-tty-lease.json');assert not target.exists()
raw=p.read_bytes();fd=os.open(target,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600);os.write(fd,raw);os.fsync(fd);os.close(fd)
d=os.open(target.parent,os.O_DIRECTORY|os.O_RDONLY);os.fsync(d);os.close(d)
assert target.read_bytes()==raw and p.lstat().st_ino==s.st_ino and p.lstat().st_mtime_ns==s.st_mtime_ns and not proc.exists();p.unlink()
print(json.dumps({'testStopped':True,'ownerDead':True,'leaseArchived':True,'quarantineKept':True,'productionModified':False}))
