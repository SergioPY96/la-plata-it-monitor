import base64,datetime,gzip,hashlib,json,pathlib,collections
phrases=['statement timeout','lock timeout','user request','administrator command','idle-in-transaction timeout','idle-session timeout','remaining connection slots','too many clients','too many connections','the database system is starting up','the database system is shutting down','connection slots are reserved','deadlock detected','out of memory','could not serialize access','canceling authentication due to timeout']
counts=collections.Counter();rows=[]
for file in pathlib.Path('/var/log/postgresql').glob('postgresql-16-main.log'):
 with file.open('rb')as f:f.seek(max(0,file.stat().st_size-2097152));text=f.read(2097152).decode(errors='replace')
 for line in text.splitlines():
  if not line.startswith('2026-11-25 06:0')or not('ERROR:'in line or'FATAL:'in line):continue
  reasons=[s for s in phrases if s in line];severity='FATAL'if'FATAL:'in line else'ERROR'
  # Never emit full lines, role names, databases or SQL parameters.
  rows.append({'time':line[:23],'severity':severity,'reason':reasons or['unclassified']})
  for s in reasons or['unclassified']:counts[s]+=1
report={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'read_only':True,'remote_files_created':0,'dvr_requests':0,'source':'bounded_postgresql_log_read','window_utc':'2026-11-25 06:00 through 06:09','counts':dict(counts),'events':rows}
packed=gzip.compress(json.dumps(report,separators=(',',':')).encode());s=base64.b64encode(packed).decode();print('AUDIT_BEGIN=FREQUENCY_20261125',flush=True)
for i in range(0,len(s),100):print('AUDIT_DATA='+s[i:i+100],flush=True)
print('AUDIT_SHA256='+hashlib.sha256(packed).hexdigest(),flush=True);print('AUDIT_END=FREQUENCY_20261125',flush=True)
