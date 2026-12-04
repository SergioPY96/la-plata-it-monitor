// Offline audit only. No transport, database client, application parser or production writes.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {analyze}=require('./analyze.cjs'),{sanitized}=require('./capture.cjs');
const data=JSON.parse(fs.readFileSync(path.join(__dirname,'FINAL-ANONYMIZED.json'))),capture=data['CAPTURE.json'],final=data['CAPTURE-FINAL.json'];
assert.equal(capture.completed,true);assert.equal(final.disabled,true);assert.equal(final.health,true);assert.equal(final.environmentRestored,true);
assert.ok(capture.records.length<=256);assert.ok(Buffer.byteLength(JSON.stringify(capture.records))<=1048576);
const replies={},latest=new Map();
for(const r of capture.records){sanitized(r);const key=[r.http_status,r.content_type,r.response_kind,(r.structure?.roots||[]).join(',')].join(' | ');replies[key]=(replies[key]||0)+1;const old=latest.get(r.device_key);if(!old||Date.parse(r.observed_at)>Date.parse(old.observed_at))latest.set(r.device_key,r);}
const rows=[];
for(const r of latest.values()){
 const samples=(r.structure?.samples||[]).filter(s=>Number.isInteger(s.fields.chanNo?.value)),legacy=r.legacy_pair||[],ids=samples.map(s=>s.fields.chanNo.value).sort((a,b)=>a-b);
 const complete=ids.length===legacy.length&&ids.length>0&&new Set(ids).size===ids.length&&ids.every((n,i)=>n===i+1);
 for(const c of legacy){
  const s=complete?samples.find(s=>s.fields.chanNo.value===c.number):null,f=s?.fields||{};
  const candidate=c.state==='unverified'&&f.online?.type==='number'&&f.online.value===1&&f.signal?.type==='number'&&[0,1].includes(f.signal.value);
  rows.push({device_key:r.device_key,model:r.model,firmware:r.firmware,observed_at:r.observed_at,channel:c.number,legacy_state:c.state,resolution:c.resolution,http_status:r.http_status,response_kind:r.response_kind,root:(r.structure?.roots||[]).join(','),complete_one_based:complete,online:f.online?.value??null,signal:f.signal?.value??null,record:f.record?.value??null,enable:f.enable?.value??null,candidate_only:candidate});
 }
}
const baseline=JSON.parse(fs.readFileSync(path.join(__dirname,'../channel-metadata-audit/20261119/EVIDENCIA.json')));
const baselineUnknown=baseline.rows.flatMap(r=>r.channels.filter(c=>c.state==='unverified').map(c=>({model:r.model,firmware:r.firmware,channel:c.number,resolution:c.legacy_metadata?.res_desc})));
assert.equal(baselineUnknown.length,69);
const candidates=rows.filter(r=>r.candidate_only);
// Only claim a baseline match when model+firmware+channel resolves to exactly one baseline row.
for(const r of candidates){const matches=baselineUnknown.filter(b=>b.model===r.model&&b.firmware===r.firmware&&b.channel===r.channel&&b.resolution===r.resolution);assert.equal(matches.length,1,'Ambiguous baseline candidate');}
const result={captureWindow:{start:capture.started_at,end:capture.until,exported_at:capture.exported_at},records:capture.records.length,devices:latest.size,scope:capture.scope_devices,replies,groups:analyze(capture.records),baselineUnknown:69,baselineSignalLoss:21,baselineCandidates:candidates,unverifiedNotAddressed:69-candidates.length,signalStatesChanged:0,additionalDvrRequests:0,latestCapturedChannelCounts:rows.reduce((a,r)=>(a[r.legacy_state]=(a[r.legacy_state]||0)+1,a),{})};
assert.equal(candidates.length,10);assert.equal(candidates.filter(c=>c.resolution==='PAL').length,6);
fs.writeFileSync(path.join(__dirname,'ANALISIS.json'),JSON.stringify(result,null,2)+'\n');
const columns=Object.keys(rows[0]),csv=v=>'"'+String(v??'').replaceAll('"','""')+'"';
fs.writeFileSync(path.join(__dirname,'CANALES-EVIDENCIA.csv'),'\ufeff'+[columns.join(','),...rows.map(r=>columns.map(c=>csv(r[c])).join(','))].join('\n')+'\n');
console.log(JSON.stringify({records:result.records,devices:result.devices,rows:rows.length,candidates:candidates.length,remaining:result.unverifiedNotAddressed,counts:result.latestCapturedChannelCounts,operationalChanges:0}));
