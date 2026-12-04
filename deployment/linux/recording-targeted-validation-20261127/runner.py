"""Fork only the audited child into existing caps. No files/units/config changes."""
import pathlib,os,subprocess,json,resource,base64,hashlib,gzip,datetime
P=pathlib.Path
assert os.getuid()==0
unit='la-plata-it-monitor-pilot.service'
pid=int(subprocess.check_output(['/usr/bin/systemctl','show',unit,'-p','MainPID','--value'],text=True).strip())
status=(P('/proc')/str(pid)/'status').read_text();uid=int(status.split('Uid:')[1].split()[0]);gid=int(status.split('Gid:')[1].split()[0]);assert uid==999
group=(P('/proc')/str(pid)/'cgroup').read_text().split('0::')[1].splitlines()[0]
assert group=='/laplatamonitor.slice/laplatamonitor-pilot.slice/la-plata-it-monitor-pilot.service'
source=base64.b64decode(SOURCE_B64).decode()
def child_setup():
 # Place only this new PID under unchanged existing CPU/RAM/I/O/pids limits.
 (P('/sys/fs/cgroup'+group)/'cgroup.procs').write_text(str(os.getpid()))
 resource.setrlimit(resource.RLIMIT_CPU,(15,15));resource.setrlimit(resource.RLIMIT_NOFILE,(128,128));os.nice(10)
env={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8','HOME':'/nonexistent','AUDIT_UID':str(uid),'AUDIT_GID':str(gid)}
r=subprocess.run(['/usr/bin/node','--max-old-space-size=64','--input-type=module'],input=source,text=True,capture_output=True,timeout=150,env=env,cwd='/opt/la-plata-it-monitor-pilot/current',preexec_fn=child_setup)
lines=r.stdout.splitlines();reports=[json.loads(x[len('RESULT_JSON='):]) for x in lines if x.startswith('RESULT_JSON=')]
result=reports[-1] if reports else {'completed':False,'reason':'no_final_result','childExit':r.returncode,'stderrBytes':len(r.stderr),'progress':[json.loads(x) for x in lines if x.startswith('{')]}
result['execution']={'childExit':r.returncode,'sameCgroupAsBackend':True,'unitModified':False,'temporaryCgroupMembershipOnly':True,'cpuLimitSeconds':15,'nodeOldSpaceMiB':64,'serverFilesCreated':0}
packed=gzip.compress(json.dumps(result,separators=(',',':')).encode(),mtime=0);encoded=base64.b64encode(packed).decode()
print('LIVE_RESULT_BEGIN',flush=True)
for i in range(0,len(encoded),40):print('LIVE_DATA='+encoded[i:i+40],flush=True)
print('LIVE_SHA256='+hashlib.sha256(packed).hexdigest(),flush=True);print('LIVE_RESULT_END',flush=True)
