// Offline reconstruction of sanitized samples, not a replay of captured wire bodies.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {modernChannels} from '../../../../backend/src/adapters/recorders/hikvision/parse.js';
const read=p=>JSON.parse(fs.readFileSync(new URL(p,import.meta.url)));
const evidence=read('../FINAL-ANONYMIZED.json'),baseline=read('../../channel-metadata-audit/20261119/EVIDENCIA.json');
const capture=evidence['CAPTURE.json'],frames=capture.records.filter(r=>r.structure?.samples.length),comparisons=[],candidates=new Map();
const normalize=s=>s==='normal'?'signal_present':s;
let knownComparisons=0;
for(const r of frames){
 const data={ChanStatusList:{ChanStatus:r.structure.samples.map(s=>Object.fromEntries(Object.entries(s.fields).map(([k,v])=>[k,v.value])))}};
 let channels;try{channels=modernChannels(data,{experimentalChanStatusList:true,profile:{model:r.model,firmware_version:r.firmware}});}catch(e){assert.equal(e.category,'invalid_response');comparisons.push({device_key:r.device_key,model:r.model,firmware:r.firmware,at:r.observed_at,result:'legacy_fallback_unknown_profile'});continue;}
 for(const c of r.legacy_pair){
  const actual=channels.find(x=>x.number===c.number);assert.ok(actual);
  if(c.state!=='unverified'){assert.equal(normalize(actual.state),c.state);knownComparisons++;}
  comparisons.push({device_key:r.device_key,model:r.model,firmware:r.firmware,at:r.observed_at,channel:c.number,before:c.state,after:normalize(actual.state),online:actual.online,signal:actual.signal,record:actual.record,enabled:actual.enabled,reason:actual.experimental_signal.reason});
  if(c.state==='unverified')candidates.set([r.model,r.firmware,c.number,c.resolution].join('|'),{after:normalize(actual.state),reason:actual.experimental_signal.reason});
 }
}
const counts={},rows=[];
for(const r of baseline.rows)for(const c of r.channels){
 const candidate=c.state==='unverified'?candidates.get([r.model,r.firmware,c.number,c.legacy_metadata.res_desc].join('|')):null;
 const after=candidate?.after||c.state;counts[after]=(counts[after]||0)+1;
 rows.push({branch:r.branch,model:r.model,firmware:r.firmware,channel:c.number,before:c.state,after,reason:candidate?.reason||'baseline_retained_no_supported_new_evidence'});
}
assert.equal(rows.length,304);assert.equal(rows.filter(r=>r.after!==r.before).length,6);
assert.deepEqual(counts,{signal_present:220,unverified:63,no_video:21});
const csv=v=>'"'+String(v).replaceAll('"','""')+'"',columns=Object.keys(rows[0]);
fs.writeFileSync(new URL('COMPARACION-CANALES.csv',import.meta.url),'\ufeff'+[columns.join(','),...rows.map(r=>columns.map(c=>csv(r[c])).join(','))].join('\n')+'\n');
const result={sourceRecords:87,reconstructedFrames:frames.length,unreconstructableRecords:87-frames.length,rawBodiesAvailable:false,knownComparisons,changedChannels:rows.filter(r=>r.after!==r.before),pendingLite:rows.filter(r=>r.reason==='profile_requires_signal_validation'),simulatedBaselineCounts:counts,operationalChanges:0,additionalDvrRequests:0,comparisons};
fs.writeFileSync(new URL('RESULTADOS.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({changed:result.changedChannels.length,pendingLite:result.pendingLite.length,counts,knownComparisons,operationalChanges:0}));
