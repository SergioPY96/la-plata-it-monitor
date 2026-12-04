import os,socket,pathlib
assert os.getuid()==0 and socket.gethostname()=='monitor-phase11-lab'
p=pathlib.Path('/etc/la-plata-it-monitor-pilot/private/backend.env');s=p.read_text();old='CORS_ALLOWED_ORIGINS=https://tauri.localhost,tauri://localhost'
assert s.count(old)==1
stat=p.stat();tmp=p.with_name('backend.env.lab-correction');fd=os.open(tmp,os.O_WRONLY|os.O_CREAT|os.O_EXCL,stat.st_mode&0o777)
with os.fdopen(fd,'w') as f:
 f.write(s.replace(old,'CORS_ALLOWED_ORIGINS=https://tauri.localhost'));f.flush();os.fsync(f.fileno());os.fchown(f.fileno(),stat.st_uid,stat.st_gid)
os.replace(tmp,p)
print('Fictitious lab CORS corrected; no credentials printed or changed')
