"""Existing evidence only. Runs in RAM, no remote files, no DVR calls."""
import json,subprocess,datetime as dt,pathlib,hashlib,base64,gzip,re,collections
P=pathlib.Path;S=dt.datetime.fromisoformat('2026-11-26T21:06:59+00:00');E=dt.datetime.fromisoformat('2026-11-27T10:52:58.941067+00:00')
def run(a,**kw):
 r=subprocess.run(a,text=True,capture_output=True,timeout=40,**kw)
 if r.returncode:raise RuntimeError('readonly_read_failed:'+P(a[0]).name)
 return r.stdout
def sql(q):
 out=run(['/usr/sbin/runuser','-u','postgres','--','/usr/bin/psql','-XqAt','-v','ON_ERROR_STOP=1','-d','laplata_monitor_pilot'],input="BEGIN READ ONLY;SET LOCAL statement_timeout='15s';SET LOCAL lock_timeout='1s';SET LOCAL max_parallel_workers_per_gather=0;\nSELECT coalesce(jsonb_agg(x),'[]') FROM ("+q+")x;\nROLLBACK;")
 return json.loads(out.strip())
recordings={}
for label,a,b in [('previousMatched',S-dt.timedelta(days=1),E-dt.timedelta(days=1)),('previousFull',S-dt.timedelta(days=1),S)]:
 recordings[label]=sql("SELECT c.id,c.device_id,b.number branch,c.started_at,c.finished_at,c.latency_ms,c.status,c.details->>'category' category,c.details->>'block_reason' block_reason,c.details->>'search_queries' search_queries,c.details->>'request_count' request_count,c.details->'window' search_window,jsonb_build_object('time_basis',c.details->'recording_policy'->>'time_basis','mode',c.details->'recording_policy'->>'mode','gap_minutes',c.details->'recording_policy'->>'gap_minutes') policy,(SELECT jsonb_agg(jsonb_build_object('path',a->>'path','method',a->>'method','channel_number',a->'channel_number','interval_start',a->'interval_start','interval_end',a->'interval_end','position',a->'position','schema_variant',a->'schema_variant','position_tag',a->'position_tag','xml_namespace',a->'xml_namespace','started_at',a->'started_at','finished_at',a->'finished_at','duration_ms',a->'duration_ms','category',a->'category','technical',(SELECT jsonb_object_agg(k,v) FROM jsonb_each(coalesce(a->'technical','{}'))t(k,v) WHERE k IN('reason','http_status','response_received','format','response_bytes','position','expected_total','received_count','declared_count','status','flag','xml_well_formed','search_id_matches')))) FROM jsonb_array_elements(coalesce(c.details->'attempts','[]'))a) attempts,(SELECT jsonb_agg(jsonb_build_object('number',ch->'number','state',ch->'state','category',ch->'category','search_complete',ch->'search_complete','latest_verified',ch->'latest_verified')) FROM jsonb_array_elements(coalesce(c.details->'channels','[]'))ch) channels FROM checks c JOIN devices d ON d.id=c.device_id JOIN branches b ON b.id=d.branch_id WHERE c.started_at>='%s' AND c.started_at<'%s' AND c.check_type='automatic_recordings' ORDER BY b.number,c.started_at"%(a.isoformat(),b.isoformat()))

b=gzip.compress(json.dumps(recordings).encode(),mtime=0);v=base64.b64encode(b).decode();print('PRE_BEGIN')
for i in range(0,len(v),50):print('PRE_DATA='+v[i:i+50])
print('PRE_SHA256='+hashlib.sha256(b).hexdigest());print('PRE_END')
