import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import{legacyChannels,parsePayload}from'../src/adapters/recorders/hikvision/parse.js';import{incidentObservations}from'../src/incidents/evaluate.js';
const parse=item=>legacyChannels({VideoInputChannelList:{VideoInputChannel:item}})[0];
test('legacy metadata preserves original fields independently from signal, enablement and recording',()=>{
 for(const flag of [true,false,0,1,'true','false','0','1']){
  const c=parse({id:1,resDesc:' HD720P25 ',videoInputEnabled:flag,videoFormat:'PAL',inputPort:'1',record:1});
  assert.equal(c.state,'signal_present');assert.equal(c.record,null);assert.equal(c.enabled,undefined);assert.equal(c.legacy_metadata.res_desc,' HD720P25 ');assert.equal(c.legacy_metadata.video_format,'PAL');assert.equal(c.legacy_metadata.input_port,1);assert.equal(c.legacy_metadata.enabled_reported,flag);
 }
 for(const flag of [true,false]){const c=parse({id:1,videoInputEnabled:flag,videoFormat:'HD720P25'});assert.equal(c.state,'unverified');assert.equal(c.legacy_metadata.reason,'resolution_missing');}
 const lost=parse({id:1,resDesc:'NO VIDEO',videoInputEnabled:false});assert.equal(lost.state,'no_video');assert.equal(lost.legacy_metadata.video_input_enabled,false);
});
test('reasons distinguish missing, empty, invalid and unvalidated resolution; no generic resolution acceptance',()=>{
 for(const [item,reason]of [[{},'resolution_missing'],[{resDesc:''},'resolution_empty'],[{resDesc:' '},'resolution_empty'],[{resDesc:42},'resolution_invalid_type'],[{resDesc:{}},'resolution_invalid_type'],[{resDesc:'PAL'},'resolution_not_validated'],[{resDesc:'FICTITIOUS_UNKNOWN'},'resolution_not_validated']]){const c=parse({id:1,...item});assert.equal(c.state,'unverified');assert.equal(c.legacy_metadata.reason,reason);}
});
test('metadata is bounded, redacted and cannot copy unrelated XML/credentials',()=>{
 const c=legacyChannels({VideoInputChannelList:{VideoInputChannel:{id:1,resDesc:'FICTITIOUS_SECRET',videoFormat:'SECRET_FORMAT',password:'do not copy',userName:'do not copy',other:{secret:'do not copy'}}}},{redact:['FICTITIOUS_SECRET','SECRET_FORMAT']})[0];assert.equal(c.legacy_metadata.res_desc,null);assert.equal(c.legacy_metadata.video_format,null);assert.doesNotMatch(JSON.stringify(c),/FICTITIOUS_SECRET|SECRET_FORMAT|do not copy/);
 assert.equal(parse({id:1,resDesc:'A'.repeat(200)}).legacy_metadata.res_desc,null);assert.equal(parse({id:1,resDesc:'PAL\n'}).legacy_metadata.res_desc,null);
});
test('XML/JSON and 4/8/16 channel lists retain signal/loss classifications and separate metadata',()=>{
 for(const n of [4,8,16]){const body='<VideoInputChannelList xmlns="http://www.hikvision.com/ver20/XMLSchema">'+Array.from({length:n},(_,i)=>'<VideoInputChannel><id>'+(i+1)+'</id><resDesc>'+(i===n-1?'NO VIDEO':'HD720P30')+'</resDesc><videoInputEnabled>true</videoInputEnabled><videoFormat>PAL</videoFormat></VideoInputChannel>').join('')+'</VideoInputChannelList>';const rows=legacyChannels(parsePayload(body));assert.equal(rows.length,n);assert.equal(rows.at(-1).state,'no_video');assert.equal(rows.filter(c=>c.state==='signal_present').length,n-1);assert.ok(rows.every(c=>c.legacy_metadata.video_input_enabled===true&&c.record===null));}
});
test('all 304 saved normalized channel states and incident observations remain identical with explanatory metadata',()=>{
 const e=JSON.parse(fs.readFileSync(new URL('../../deployment/linux/channel-compatibility-study/EVIDENCIA.json',import.meta.url)));let unknown=0;
 for(const d of e.rows.filter(d=>d.branch)){
  const before={device:{state:d.authenticated==='true'?'normal':'unverified',authenticated:d.authenticated==='true'},channels:d.channels,storage:{state:'normal',disks:[{state:'normal'}]},category:'normal'};
  const after={...before,channels:before.channels.map(c=>({...c,legacy_metadata:{version:1,source:'video_inputs',video_input_enabled:false,reason:'resolution_missing'}}))};const inventory=d.channels.map(c=>({id:d.device*1000+c.number,channel_number:c.number}));
  assert.deepEqual(incidentObservations(after,inventory),incidentObservations(before,inventory));unknown+=after.channels.filter(c=>c.state==='unverified').length;
 }
 assert.equal(unknown,68);
});
