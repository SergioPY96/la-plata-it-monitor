import pathlib,json,time,sys
P=pathlib.Path;p=P('/home/lpsupp/production-6531-upload/server.py');q={'__name__':'reviewed'};exec(compile(p.read_bytes(),str(p),'exec'),q);h=q['h'];v=q['v'];W=q['W'];save=q['save'];run=q['run'];branch=int(sys.argv[1]);assert branch in [8,65];device=6 if branch==8 else 1
row=h['pgjson']("SELECT jsonb_build_object('branch',b.number,'ip',host(d.ip_address),'enabled',d.enabled,'branch_enabled',b.enabled,'global',(SELECT enabled FROM monitoring_control WHERE id=1),'recordings',r.enabled,'mode',r.mode,'interval',r.interval_seconds,'period',r.period) FROM devices d JOIN branches b ON b.id=d.branch_id JOIN device_recording_monitoring r ON r.device_id=d.id WHERE d.id="+str(device),db=h['DB']);assert row['branch']==branch and row['ip']=='172.168.'+str(100+branch)+'.8' and all(row[k] for k in ['enabled','branch_enabled','global','recordings']) and row['mode']=='unknown'
previous=h['pgjson']("SELECT to_jsonb(coalesce(max(id),0)) FROM checks WHERE device_id="+str(device)+" AND check_type='automatic_recordings'",db=h['DB'])
h['pg']("BEGIN; UPDATE device_recording_monitoring SET next_due_at=now() WHERE device_id="+str(device)+" AND enabled; INSERT INTO monitoring_audit(action,instance_id,device_id,enabled,details) VALUES('device_config',gen_random_uuid(),"+str(device)+",true,'{\"kind\":\"recording_validation_dispatch\",\"reference\":\"ETAPA_6.5.31\"}'); COMMIT;",db=h['DB'],user='lp_monitor_pilot_admin',owner=True)
print(json.dumps({'scheduledControlledValidation':branch,'previousCheckId':previous}),flush=True)
result=None
for i in range(80):
 data=h['pgjson']("SELECT coalesce((SELECT jsonb_build_object('id',id,'started_at',started_at,'finished_at',finished_at,'latency_ms',latency_ms,'status',status,'details',details) FROM checks WHERE device_id="+str(device)+" AND check_type='automatic_recordings' AND id>"+str(previous)+" AND finished_at IS NOT NULL ORDER BY id DESC LIMIT 1),'null'::jsonb)",db=h['DB'])
 if data:result=data;break
 time.sleep(1)
assert result is not None,'bounded_validation_not_completed'
d=result['details'];safe={'branch':branch,'device_id':device,'check_id':result['id'],'started_at':result['started_at'],'finished_at':result['finished_at'],'duration_ms':result['latency_ms'],'status':result['status'],'category':d['category'],'source':d['source'],'window':d['window'],'search_queries':d.get('search_queries'),'search_limit':d.get('search_limit'),'channels':[{k:c.get(k) for k in ['number','state','latest_verified','search_complete','last_recording_at','last_recording_end_at','category','recording_health','signal_observation','last_known_recording','technical']} for c in d['channels']]}
save('PILOT-'+str(branch)+'.json',safe);print(json.dumps(safe),flush=True)
