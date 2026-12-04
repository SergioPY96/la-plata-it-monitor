"""Temporary 24h pilot observer. Read-only SQL; only rollback uses the admin API."""
import datetime,json,os,pathlib,subprocess,time,fcntl
WORK=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/cache-jsonb-validation')
TARGETS=[5,10,11,12,13]
def decision(s,strikes):
    hard=s['expired']>0 or s['leases']>2 or s['clock_gap']>450
    soft=s['pending']>10 or s['lateness']>60 or s.get('cpu',0)>.15 or s.get('memory',0)>384*1024*1024 or (s['checks']>=20 and (s['timeouts']/s['checks']>.02 or (s.get('general_metrics',{}).get('p95_ms') or 0)>2000))
    strikes=strikes+1 if soft else 0
    return hard or strikes>=3,strikes
def save(name,value):
    p=WORK/name;tmp=p.with_suffix('.next');fd=os.open(tmp,os.O_WRONLY|os.O_CREAT|os.O_TRUNC,0o600)
    with os.fdopen(fd,'w')as f:json.dump(value,f,indent=2)
    os.replace(tmp,p)
def run(args,timeout=15,**kw):return subprocess.run(args,check=True,capture_output=True,text=True,timeout=timeout,**kw).stdout
def snapshot(start):
    assert set(start)<=set('0123456789-T:.+Z')
    q="""BEGIN READ ONLY; SET LOCAL statement_timeout='5s'; SET LOCAL lock_timeout='1s';
SELECT json_build_object('at',now(),'leases',(SELECT count(*) FROM device_monitoring WHERE lease_until>now()),
'expired',(SELECT count(*) FROM device_monitoring WHERE claim_token IS NOT NULL AND lease_until<=now()),
'pending',(SELECT count(*) FROM device_monitoring m JOIN devices d ON d.id=m.device_id JOIN branches b ON b.id=d.branch_id LEFT JOIN device_clock_monitoring c ON c.device_id=d.id LEFT JOIN device_recording_monitoring r ON r.device_id=d.id WHERE d.enabled AND b.enabled AND d.lifecycle_status='active' AND(m.lease_until IS NULL OR m.lease_until<=now()) AND least(m.next_due_at,c.next_due_at,CASE WHEN r.enabled THEN r.next_due_at ELSE 'infinity' END)<now()),
'lateness',(SELECT greatest(0,coalesce(max(EXTRACT(EPOCH FROM now()-least(m.next_due_at,c.next_due_at,CASE WHEN r.enabled THEN r.next_due_at ELSE 'infinity' END))),0)) FROM device_monitoring m JOIN devices d ON d.id=m.device_id JOIN branches b ON b.id=d.branch_id LEFT JOIN device_clock_monitoring c ON c.device_id=d.id LEFT JOIN device_recording_monitoring r ON r.device_id=d.id WHERE d.enabled AND b.enabled AND d.lifecycle_status='active' AND(m.lease_until IS NULL OR m.lease_until<=now())),
'clock_gap',(SELECT coalesce(max(gap),0) FROM(SELECT EXTRACT(EPOCH FROM started_at-lag(started_at)OVER(PARTITION BY device_id ORDER BY started_at))gap FROM checks WHERE device_id IN(5,10,11,12,13) AND check_type='automatic_clock' AND started_at>now()-interval '20 minutes')a),
'checks',(SELECT count(*) FROM checks WHERE device_id IN(5,10,11,12,13) AND check_type='automatic_isapi' AND started_at>='%s'),
'timeouts',(SELECT count(*) FROM checks WHERE device_id IN(5,10,11,12,13) AND check_type='automatic_isapi' AND started_at>='%s' AND details->>'category'='timeout'),
'general_metrics',(SELECT json_build_object('avg_ms',avg(latency_ms),'p95_ms',percentile_cont(.95)WITHIN GROUP(ORDER BY latency_ms),'errors',count(*)FILTER(WHERE status='error')) FROM checks WHERE device_id IN(5,10,11,12,13) AND check_type='automatic_isapi' AND started_at>='%s'),
'recording_metrics',(SELECT json_build_object('n',count(*),'avg_ms',avg(latency_ms),'p95_ms',percentile_cont(.95)WITHIN GROUP(ORDER BY latency_ms),'errors',count(*)FILTER(WHERE status='error')) FROM checks WHERE check_type='automatic_recordings' AND started_at>='%s'),
'incident_events',(SELECT json_agg(x) FROM(SELECT i.problem_type,e.event_type,count(*) n FROM incident_events e JOIN incidents i ON i.id=e.incident_id WHERE i.device_id IN(5,10,11,12,13) AND e.created_at>='%s' GROUP BY 1,2)x),
'scope',(SELECT json_agg(json_build_array(d.id,m.interval_seconds,d.enabled,b.enabled)) FROM devices d JOIN branches b ON b.id=d.branch_id JOIN device_monitoring m ON m.device_id=d.id WHERE d.id IN(5,10,11,12,13)));
ROLLBACK;"""%(start,start,start,start,start)
    s=json.loads(run(['/usr/sbin/runuser','-u','postgres','--','/usr/bin/psql','-XqAt','--set=ON_ERROR_STOP=1','-d','laplata_monitor_pilot','-c',q]))
    values=dict(l.split('=',1)for l in run(['/usr/bin/systemctl','show','la-plata-it-monitor-pilot.service','-p','CPUUsageNSec,MemoryCurrent']).splitlines())
    s['cpu_ns']=int(values['CPUUsageNSec']);s['memory']=int(values['MemoryCurrent']);return s
def main():
    applied=json.loads((WORK/'PILOT-APPLIED.json').read_text());begin=datetime.datetime.fromisoformat(applied['at'].replace('Z','+00:00'))
    deadline=begin+datetime.timedelta(hours=24);previous=None;strikes=errors=0
    lock=WORK/'WATCH.lock';fd=os.open(lock,os.O_CREAT|os.O_WRONLY,0o600);fcntl.flock(fd,fcntl.LOCK_EX|fcntl.LOCK_NB)
    try:
        while datetime.datetime.now(datetime.timezone.utc)<deadline:
            try:
                state=json.loads(pathlib.Path('/opt/la-plata-it-monitor-pilot/deployment.json').read_text())
                if state['stage']!='6.5.42-isapi-cache-jsonb':save('WATCH-STATUS.json',{'status':'stopped_external_deployment'});return
                s=snapshot(applied['at']);now=time.monotonic()
                if sorted(s['scope'])!=[[v,300,True,True]for v in sorted(TARGETS)]:save('WATCH-STATUS.json',{'status':'stopped_external_configuration','at':s['at']});return
                if previous:s['cpu']=max(0,s['cpu_ns']-previous[1])/1e9/(now-previous[0])
                previous=(now,s['cpu_ns']);revert,strikes=decision(s,strikes);errors=0
                # One append-only anonymous measurement per minute; no secrets.
                log=os.open(WORK/'WATCH.jsonl',os.O_WRONLY|os.O_CREAT|os.O_APPEND,0o600)
                with os.fdopen(log,'w')as f:f.write(json.dumps(s)+'\n')
                save('WATCH-STATUS.json',{'status':'observing','at':s['at'],'deadline':deadline.isoformat(),'samples_general':s['checks'],'strikes':strikes,'revert_required':revert})
                if revert:
                    out=run(['/usr/bin/node',str(WORK/'pilot.cjs'),'--confirm=REVERT_PILOT_ONLY_01_05'],60)
                    save('WATCH-STATUS.json',{'status':'reverted','at':s['at'],'result':json.loads(out)});return
            except Exception:
                errors+=1
                if errors>=3:
                    try:run(['/usr/bin/node',str(WORK/'pilot.cjs'),'--confirm=REVERT_PILOT_ONLY_01_05'],60);status='reverted_observation_failure'
                    except Exception:status='blocked_rollback_requires_operator'
                    save('WATCH-STATUS.json',{'status':status,'errors':errors});return
            time.sleep(60)
        save('WATCH-STATUS.json',{'status':'window_finished_requires_review','deadline':deadline.isoformat(),'automatic_expansion':False})
    finally:os.close(fd) # Kernel releases the lock even after a terminated observer.
if __name__=='__main__':main()


