"""Private stdin -> real root console in the isolated guest; never echo secrets."""
import os,sys,json,pty,subprocess,select,time,termios,socket,pathlib
assert socket.gethostname()=='monitor-phase11-lab' and os.getuid()==0
assert pathlib.Path('/sys/class/dmi/id/sys_vendor').read_text().strip()=='QEMU'
value=json.load(sys.stdin)
assert value['action'] in ('prepare','activate','resume','status')
secrets=([value['password'],value['password']] if value['action']=='prepare' else [value['custody_ack']] if value['action']=='activate' else [])
assert all(isinstance(s,str) and 0<len(s.encode())<=512 and '\n' not in s and '\r' not in s for s in secrets)
master,slave=pty.openpty()
child=subprocess.Popen(['/usr/bin/node','/opt/la-plata-it-monitor-pilot/current/development/auth-release-20261204/backend/provision-cli.cjs',value['action']],stdin=slave,stdout=slave,stderr=slave,close_fds=True)
output=bytearray();index=0;started=time.monotonic();deadline=started+300;last_sent=0
try:
 while time.monotonic()<deadline:
  ready,_,_=select.select([master],[],[],.05)
  if ready:
   try:chunk=os.read(master,65536)
   except OSError:break
   if not chunk:break
   output.extend(chunk)
   assert len(output)<65536,'output_limit'
  # Require hidden input mode and a new colon-terminated prompt before each send.
  if index<len(secrets) and not termios.tcgetattr(slave)[3]&termios.ECHO and len(output)>last_sent and output.rstrip().endswith(b':'):
   os.write(master,secrets[index].encode()+b'\r');index+=1;last_sent=len(output)
  if child.poll() is not None:break
 else:raise TimeoutError('protected_cli_timeout')
 child.wait(timeout=10)
 for secret in secrets:assert secret.encode() not in output,'secret_echoed'
 lines=output.decode('utf8',errors='replace').replace('\r','').splitlines()
 data=next((json.loads(line) for line in reversed(lines) if line.startswith('{')),None)
 assert data is not None,'structured_result_missing'
 print(json.dumps({'exitCode':child.returncode,'result':data,'secretsEchoed':False,'hiddenInputs':index,'elapsedSeconds':round(time.monotonic()-started,3)}))
finally:
 if child.poll() is None:child.terminate();child.wait(timeout=10)
 os.close(master);os.close(slave)
