const fs=require('fs'),p=require('path'),stage='deployment/linux/production-6538';
let f='backend/test/clock.test.js',s=fs.readFileSync(f,'utf8').replace('clockTargetSignature}', 'clockTargetSignature,assessClock,CLOCK_POLICY}');
s=s.replace("[[0,'normal'],[30,'normal'],[-30,'normal'],[30.1,'warning'],[-31,'warning'],[120,'warning'],[-120,'warning'],[120.1,'critical'],[-121,'critical']]", "[[0,'normal'],[30,'normal'],[-31,'normal'],[120,'normal'],[-121,'normal'],[3599.999,'normal'],[3600,'normal'],[-3600,'normal'],[3600.001,'critical'],[-3600.001,'critical']]");
const begin=s.indexOf("test('two consecutive warnings"),end=s.indexOf("test('unknown observations",begin);
s=s.slice(0,begin)+`test('two critical readings and two allowed readings recover without warning severity',()=>{let s=advance({},4000,0);assert.equal(s.confirmed_level,'normal');s=advance(s,4000,15);assert.equal(s.confirmed_level,'critical');s=advance(s,3600,30);assert.equal(s.confirmed_level,'critical');s=advance(s,-3600,45);assert.equal(s.confirmed_level,'normal');assert.equal(s.normal_streak,2);});\n\n`+s.slice(end);
s=s.replaceAll('advance({},180,','advance({},4000,').replaceAll('advance(s,180,','advance(s,4000,').replaceAll('observation(180)','observation(4000)');
s+=`
test('different Paraguay day, month or year is critical even when time difference is below one hour',()=>{
 for(const [server,dvr]of [['2026-11-10T03:05:00Z','2026-11-10T02:55:00Z'],['2026-12-01T03:05:00Z','2026-12-01T02:55:00Z'],['2027-01-01T02:55:00Z','2027-01-01T03:05:00Z']]){const r=assessClock(dvr,server);assert.equal(r.observed_level,'critical');assert.equal(r.alert_reason,'incorrect_date');assert.equal(r.date_mismatch,true);assert.ok(Math.abs(r.difference_seconds)<3600);}
});
test('UTC midnight is not Paraguay midnight, exactly one hour is allowed only on same local date',()=>{
 assert.equal(assessClock('2026-11-11T00:05:00Z','2026-11-10T23:55:00Z').observed_level,'normal');
 assert.equal(assessClock('2026-11-10T03:30:00Z','2026-11-10T02:30:00Z').observed_level,'critical');
 assert.equal(assessClock('2026-11-10T13:00:00Z','2026-11-10T12:00:00Z').observed_level,'normal');
 assert.equal(assessClock('2026-11-10T13:00:00.001Z','2026-11-10T12:00:00Z').alert_reason,'incorrect_time');
});
test('model timezone offsets remain authoritative and recording local-Z profile cannot change the clock',()=>{
 const r=parseClock({Time:{localTime:'2026-11-09T17:00:00-03:00',timeZone:'CST+3:00:00DST+1:00:00,M10.1.0/0,M3.4.0/0'}},ms);assert.equal(r.observed_level,'normal');assert.equal(r.dvr_date_paraguay,'2026-11-09');
 assert.equal(parseClock({Time:{localTime:'2026-11-09T17:00:00+08:00',timeZone:'CST-8:00:00'}},ms).alert_reason,'incorrect_time');
 assert.equal(parseClock({Time:{localTime:'2026-11-09T17:00:00',timeZone:'America/Asuncion'}},ms).difference_seconds,0);
});
test('old policy streaks cannot confirm a new alarm or recovery in one reading',()=>{
 const old={...advance(advance({},4000,0),4000,15),clock_policy:'old',normal_streak:1};
 const recovered=advance(old,60,30);assert.equal(recovered.confirmed_level,'critical');assert.equal(recovered.normal_streak,1);
 assert.equal(advance(recovered,60,45).confirmed_level,'normal');
 const pending=advance({...old,confirmed_level:'normal',critical_streak:1},4000,30);assert.equal(pending.confirmed_level,'normal');assert.equal(pending.critical_streak,1);assert.equal(pending.clock_policy,CLOCK_POLICY);
});
`;
fs.writeFileSync(f,s);
f='backend/test/clock.integration.test.js';s=fs.readFileSync(f,'utf8').replace("import test from 'node:test';", "import {reconcileClockPolicy} from '../src/diagnostics/clock-store.js';import test from 'node:test';").replace('let seconds=45','let seconds=4000');
s=s.replaceAll("'warning'","'critical'").replaceAll('seconds=180','seconds=7200').replace('first warning is pending; second opens one warning','first critical reading is pending; second opens one critical incident').replace('critical requires two readings above 120','critical readings above one hour remain confirmed');
s=s.replace("await t.test('confirmed drift is available for recording warnings; administrative closure resets confirmation',async()=>{await due();", "await t.test('confirmed drift is available for recording warnings; administrative closure resets confirmation',async()=>{seconds=4000;await due();await due();");
const point="  await t.test('paused global monitoring";
s=s.replace(point,`  await t.test('legacy alarms within one hour are reconciled once from two recent existing readings, preserving checks and notifying recovery',async()=>{
   seconds=60;await due();await due();
   await pool.query("UPDATE device_clock_monitoring SET rule_state=jsonb_set(rule_state,'{clock_policy}','\\\"old\\\"'::jsonb) WHERE device_id=$1",[d.id]);
   const old=(await pool.query("INSERT INTO incidents(device_id,title,severity,status,origin,problem_type,opened_at) VALUES($1,'LEGACY CLOCK','warning','open','automatic','clock',now()) RETURNING id",[d.id])).rows[0];
   const before=(await pool.query('SELECT id,details FROM checks ORDER BY id')).rows;
   const client=await pool.connect();try{await client.query('BEGIN');const result=await reconcileClockPolicy(client);assert.equal(result.length,1);assert.equal(result[0].resolved,true);await client.query('COMMIT');assert.deepEqual(await reconcileClockPolicy(client),[]);}finally{client.release();}
   assert.deepEqual((await pool.query('SELECT id,details FROM checks ORDER BY id')).rows,before);
   assert.equal((await pool.query('SELECT status FROM incidents WHERE id=$1',[old.id])).rows[0].status,'resolved');
   assert.equal((await pool.query('SELECT count(*)::int n FROM notifications WHERE incident_id=$1',[old.id])).rows[0].n,1);
  });
  await t.test('failed, stale or changed-target readings never reconcile an old alarm',async()=>{
   await pool.query("UPDATE device_clock_monitoring SET rule_state=jsonb_set(rule_state,'{clock_policy}','\\\"old\\\"'::jsonb) WHERE device_id=$1",[d.id]);
   failure='timeout';await due();failure=null;
   const client=await pool.connect();try{assert.deepEqual(await reconcileClockPolicy(client),[]);}finally{client.release();}
  });
`+point);
fs.writeFileSync(f,s);
f='desktop/test/clock.test.js';s=fs.readFileSync(f,'utf8').replace('difference_seconds:90','difference_seconds:5400').replace("label:'Advertencia confirmada'","label:'Alerta confirmada'").replace("confirmed_level:'warning'","confirmed_level:'critical'").replaceAll('90 s','5.400 s').replace('Advertencia confirmada','Alerta confirmada');
// Locale grouping can be a dot or space; use the shared formatter as source of expected difference.
s=s.replace('assert.match(tr.textContent,/\\+5.400 s/);',"assert.ok(tr.textContent.includes(clockDifference(5400)));").replace('assert.match(node.textContent,/Desfase horario confirmado.*5.400 s/);',"assert.ok(node.textContent.includes(clockDifference(5400)));");
s+=`
test('new critical reasons and one-hour inclusive policy are explicit in Windows without DVR configuration controls',()=>{const dom=new JSDOM(html);try{const doc=dom.window.document;assert.match(doc.getElementById('clock-monitor').textContent,/1 hora/);assert.doesNotMatch(doc.getElementById('clock-monitor').textContent,/30 s|2 min/);for(const [reason,text]of [['incorrect_date','Fecha incorrecta en Paraguay'],['incorrect_time','Desfase mayor a 1 hora']]){updateClockViews(doc,[{...row,alert_reason:reason}]);assert.ok(doc.getElementById('clock-monitor-list').textContent.includes(text));}updateClockViews(doc,[{...row,confirmed_level:'normal',observed_level:'normal',label:'Dentro del umbral',difference_seconds:3600}]);assert.match(doc.getElementById('clock-monitor-list').textContent,/Dentro del umbral/);}finally{dom.window.close();}});
`;
fs.writeFileSync(f,s);
// Keep existing test runner safeguards and use temporary PostgreSQL; exclude the large archived package trees from the disposable copy.
s=fs.readFileSync('deployment/linux/production-6537/focused-runner.cjs','utf8').replace("!['node_modules','target','gen'].includes(path.basename(entry))","!['node_modules','target','gen','package','package-r2','package-r3','package-r4','evidence','baseline'].includes(path.basename(entry))");fs.writeFileSync(p.join(stage,'focused-runner.cjs'),s);
console.log('Boundary, date, timezone, recovery, reconciliation and frontend tests updated');
