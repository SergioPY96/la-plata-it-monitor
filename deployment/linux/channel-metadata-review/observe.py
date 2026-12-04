import pathlib,json,subprocess,datetime,hashlib
ROOT=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/channel-metadata-validation')
def query(sql):
    p=subprocess.run(['runuser','-u','postgres','--','psql','-X','-At','--set=ON_ERROR_STOP=1','-d','laplata_monitor_pilot','-c','BEGIN READ ONLY; '+sql+'; COMMIT;'],capture_output=True,text=True,timeout=45)
    if p.returncode: raise RuntimeError('read_only_query_failed')
    return json.loads(next(x for x in p.stdout.splitlines() if x.startswith('[') or x.startswith('{')))
def observe(label):
    if label not in ['BEFORE','AFTER','AFTER-CYCLES']: raise RuntimeError('invalid_label')
    rows=query("""SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.branch),'[]') FROM (
    SELECT b.number branch,d.id device,d.model,d.firmware_version,c.id check_id,c.finished_at,c.details->'device'->>'state' communication,
    coalesce(c.details->'channels','[]'::jsonb) channels,c.details->'capabilities' capabilities,c.details->'cache_metrics' cache_metrics
    FROM devices d JOIN branches b ON b.id=d.branch_id LEFT JOIN LATERAL
    (SELECT id,finished_at,details FROM checks WHERE device_id=d.id AND check_type IN ('manual_isapi','automatic_isapi') AND finished_at IS NOT NULL ORDER BY id DESC LIMIT 1)c ON true
    WHERE d.device_type IN ('dvr','nvr') AND d.lifecycle_status='active')x""")
    # Only normalized channel fields, not XML, transport URLs, identity serials or credentials.
    for row in rows:
        row['channels']=[{k:c[k] for k in ['number','state','online','record','signal','legacy_metadata'] if k in c} for c in row['channels']]
    counts={};reasons={};metadata=0;unknown_dvrs=[]
    for r in rows:
        if any(c.get('state')=='unverified' for c in r['channels']):unknown_dvrs.append(r['branch'])
        for c in r['channels']:
            s=c.get('state','unverified');counts[s]=counts.get(s,0)+1
            if c.get('legacy_metadata'):
                metadata+=1
                if s=='unverified':
                    reason=c['legacy_metadata'].get('reason','unknown');reasons[reason]=reasons.get(reason,0)+1
    totals=query("""SELECT jsonb_build_object('devices',(SELECT count(*) FROM devices),'channels',(SELECT count(*) FROM dvr_channels),'checks',(SELECT count(*) FROM checks),'max_check_id',(SELECT max(id) FROM checks),'incidents',(SELECT count(*) FROM incidents),'active_incidents',(SELECT count(*) FROM incidents WHERE status<>'resolved'),'resolved_incidents',(SELECT count(*) FROM incidents WHERE status='resolved'),'migrations',(SELECT count(*) FROM schema_migrations))""")
    result={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'label':label,'readOnly':True,'rows':rows,'counts':counts,'metadataChannels':metadata,'unverifiedDvrs':unknown_dvrs,'unknownReasons':reasons,'totals':totals}
    target=ROOT/(label+'.json')
    if target.exists():raise RuntimeError('observation_already_saved')
    target.write_text(json.dumps(result,indent=2)+'\n');target.chmod(0o600)
    print(json.dumps({k:v for k,v in result.items() if k!='rows'}),flush=True)
if __name__=='__main__':
    import sys
    observe(sys.argv[1])
