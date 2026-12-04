const fs=require('fs');let f='backend/src/monitoring/service.js',s=fs.readFileSync(f,'utf8');const point='      const job=(await client.query(`WITH selected AS (';const block=`      const clockSchema=typeof diagnosticService.runClock==='function'&&(await client.query("SELECT to_regclass('device_clock_monitoring') IS NOT NULL AS available")).rows[0]?.available;
      if(clockSchema){
        await client.query("INSERT INTO device_clock_monitoring(device_id) SELECT id FROM devices WHERE device_type='dvr' AND lifecycle_status='active' ON CONFLICT DO NOTHING");
        await client.query("INSERT INTO device_monitoring(device_id,interval_seconds,next_due_at,check_method) SELECT d.id,900,now()+interval '15 minutes','isapi' FROM devices d JOIN branches b ON b.id=d.branch_id WHERE d.device_type='dvr' AND d.lifecycle_status='active' AND d.enabled AND b.enabled ON CONFLICT DO NOTHING");
        const job=(await client.query(\`WITH selected AS (
          SELECT s.device_id,j.kind FROM device_monitoring s JOIN devices d ON d.id=s.device_id JOIN branches b ON b.id=d.branch_id
          LEFT JOIN device_recording_monitoring r ON r.device_id=d.id LEFT JOIN device_clock_monitoring c ON c.device_id=d.id
          CROSS JOIN LATERAL(SELECT kind,due FROM(VALUES
            ('diagnostic',s.next_due_at,(s.check_method IN ('tcp_connect','icmp_echo') OR s.check_method='isapi' AND d.device_type='dvr' AND d.manufacturer ILIKE '%hikvision%')),
            ('recordings',r.next_due_at,r.enabled AND d.device_type='dvr' AND d.manufacturer ILIKE '%hikvision%' AND NOT EXISTS(SELECT 1 FROM device_monitoring busy WHERE busy.claimed_kind='recordings' AND busy.lease_until>now())),
            ('clock',c.next_due_at,d.device_type='dvr')
          )q(kind,due,eligible) WHERE eligible AND due<=now() ORDER BY due,kind LIMIT 1)j
          WHERE d.enabled AND b.enabled AND d.lifecycle_status='active' AND (s.lease_until IS NULL OR s.lease_until<=now())
          ORDER BY j.due,s.device_id FOR UPDATE OF s SKIP LOCKED LIMIT 1)
          UPDATE device_monitoring m SET claim_token=$1,claimed_revision=$2,claimed_kind=selected.kind,
          lease_until=now()+CASE WHEN selected.kind='recordings' THEN interval '120 seconds' ELSE interval '60 seconds' END,
          last_attempt_at=CASE WHEN selected.kind='diagnostic' THEN now() ELSE m.last_attempt_at END,
          next_due_at=CASE WHEN selected.kind='diagnostic' THEN now()+make_interval(secs=>m.interval_seconds) ELSE m.next_due_at END
          FROM selected WHERE m.device_id=selected.device_id RETURNING m.device_id,m.claim_token,m.check_method,m.claimed_kind\`,[randomUUID(),permit.revision])).rows[0]||null;
        if(job?.claimed_kind==='clock')await client.query("UPDATE device_clock_monitoring SET last_attempt_at=now(),next_due_at=now()+interval '15 minutes' WHERE device_id=$1",[job.device_id]);
        if(job?.claimed_kind==='recordings')await client.query('UPDATE device_recording_monitoring SET last_attempt_at=now(),next_due_at=now()+make_interval(secs=>interval_seconds) WHERE device_id=$1',[job.device_id]);
        return job;
      }
`;
s=s.replace(point,block+point).replace("job.claimed_kind==='recordings'?diagnosticService.runRecordings", "job.claimed_kind==='clock'?diagnosticService.runClock(job.device_id,{claimToken:job.claim_token,signal:controller.signal}):job.claimed_kind==='recordings'?diagnosticService.runRecordings");
s=s.replace("      if(job.claimed_kind==='recordings'){\n await database.query",`      if(job.claimed_kind==='clock'){
        await database.query('UPDATE device_clock_monitoring c SET last_check_id=COALESCE($3,c.last_check_id),last_outcome=$4,last_error_category=$5 FROM device_monitoring m WHERE c.device_id=$1 AND m.device_id=c.device_id AND m.claim_token=$2',[job.device_id,job.claim_token,checkId,outcome,category]);
        await database.query("UPDATE device_monitoring SET claim_token=NULL,claimed_revision=NULL,lease_until=NULL,claimed_kind='diagnostic' WHERE device_id=$1 AND claim_token=$2",[job.device_id,job.claim_token]);
      }else if(job.claimed_kind==='recordings'){
 await database.query`);fs.writeFileSync(f,s);
f='backend/src/diagnostics/clock.js';s=fs.readFileSync(f,'utf8');s="import {createHash} from 'node:crypto';\n"+s;s=s.replace('export const CLOCK_INTERVAL_SECONDS=900;',"export const CLOCK_INTERVAL_SECONDS=900;\nexport const clockTargetSignature=d=>createHash('sha256').update(JSON.stringify([String(d.id??d.device_id),d.ip_address,d.port,d.protocol,d.adapter_key,d.manufacturer])).digest('hex');");s=s.replace("if(verified&&state.confirmed_level!=='normal'&&level!=='normal')", "if(verified&&state.confirmed_level!=='normal'&&(state.confirmed_level==='critical'?state.critical_streak===2:state.warning_streak===2))");s=s.replace("const verified=!!enabled&&fresh&&observation.state==='verified';", "const matches=!row.ip_address||observation.target_signature===clockTargetSignature(row);\n const verified=!!enabled&&fresh&&matches&&observation.state==='verified';").replace("reason:!enabled?'monitoring_disabled':!fresh?", "reason:!enabled?'monitoring_disabled':!matches?'configuration_changed':!fresh?");fs.writeFileSync(f,s);
f='backend/src/diagnostics/service.js';s=fs.readFileSync(f,'utf8').replace("import {observeClock}","import {observeClock,clockTargetSignature}");s=s.replace("const targetSignature=target?signature(target):createHash('sha256').update(JSON.stringify([d.id,d.ip_address,d.port,d.protocol])).digest('hex');", "const targetSignature=clockTargetSignature(d);");s=s.replace("SELECT rule_state,details FROM device_clock_monitoring", "SELECT rule_state,details FROM device_clock_monitoring").replace("if(['warning','critical'].includes(clock?.rule_state?.confirmed_level))", "if(clock?.details?.target_signature===clockTargetSignature(d)&&['warning','critical'].includes(clock?.rule_state?.confirmed_level))");fs.writeFileSync(f,s);console.log('Clock scheduler and target binding integrated');