import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import http from 'node:http';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {parsePayload} from '../src/adapters/recorders/hikvision/parse.js';
import {buildHddLogSearch,parseHddLogResult,searchHddEvents} from '../src/adapters/recorders/hikvision/hdd-events.js';
import {createIsapiTransport} from '../src/adapters/recorders/hikvision/transport.js';
const require=createRequire(import.meta.url);
const result=(items,status='OK',count=items.length)=>({CMSearchResult:{responseStatus:'true',responseStatusStrg:status,numOfMatches:count,matchList:{searchMatchItem:items}}});
// Synthetic HDD content in the observed wrapper, NOT a captured real HDD event.
const item=(content='HDD Read And Write Error Start')=>({logDescriptor:{metaId:'log.hikvision.com/Exception/diskerror',StartDateTime:'2026-11-10T18:05:30Z',localId:'A1',infoContent:content}});

test('08: actual sanitized 64-row page stays partial; its explicit UTC timestamps are not shifted',()=>{
 const data=JSON.parse(readFileSync(new URL('./fixtures/hdd08-real-page.json',import.meta.url),'utf8'));
 const p=parseHddLogResult(data);assert.equal(p.received_count,64);assert.equal(p.state,'partial');assert.equal(p.complete,false);assert.equal(p.uninterpreted_count,undefined);assert.deepEqual(p.events,[]);
 // Only the text below is synthetic; the wrapper and timestamp come from the real response.
 const first=structuredClone(data.CMSearchResult.matchList.searchMatchItem[0]);first.logDescriptor.infoContent='HDD Read And Write Error Start';
 const synthetic=parseHddLogResult(result([first])).events[0];assert.equal(synthetic.event_at,'2026-11-10T19:22:32.000Z');
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Asuncion',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date(synthetic.event_at));assert.equal(parts,'16:22:32');
});

test('08: sanitized real historical layout is parsed as a complete valid search without HDD matches',()=>{
 const body=readFileSync(new URL('./fixtures/hdd08-historical.xml',import.meta.url),'utf8');const p=parseHddLogResult(parsePayload(body,{search:true}));
 assert.equal(p.state,'verified');assert.equal(p.received_count,2);assert.equal(p.complete,true);assert.deepEqual(p.events,[]);
});
test('08: nested explicit Start survives inactive and preserves the local log ID without assuming a camera; fingerprint is stable',()=>{
 const row=item();row.logDescriptor.eventState='inactive';const p=parseHddLogResult(result([row]));
 assert.equal(p.events[0].code,'read_write_error');assert.equal(p.events[0].state,'failure');assert.equal(p.events[0].channel_id,'');assert.equal(p.events[0].source_local_id,'A1');assert.equal(p.events[0].event_at,'2026-11-10T18:05:30.000Z');
 assert.equal(p.events[0].fingerprint,parseHddLogResult(result([row])).events[0].fingerprint);
 assert.equal(parseHddLogResult(result([item('HDD Read And Write Error End')])).events[0].state,'recovery');
});
test('08: generic or unfamiliar HDD metadata without evidence never proves healthy or the exact read/write error',()=>{
 for(const code of ['diskerror','hdError','vendorHDDUnknown']){const row=item('');row.logDescriptor.metaId='log.hikvision.com/Exception/'+code;const p=parseHddLogResult(result([row]));assert.equal(p.complete,false);assert.equal(p.state,'partial');assert.deepEqual(p.events,[]);}
});
test('08: invalid descriptor does not discard a valid confirmed event; MORE remains incomplete',()=>{
 for(const bad of [{logDescriptor:'bad'},{logDescriptor:{}},item('future HDD status unknown')]){const p=parseHddLogResult(result([item(),bad]));assert.equal(p.state,'partial');assert.equal(p.complete,false);assert.equal(p.events.length,1);assert.equal(p.uninterpreted_count,1);}
 const p=parseHddLogResult(result([item()],'MORE',293));assert.equal(p.events.length,1);assert.equal(p.complete,false);
 const local=item();local.logDescriptor.StartDateTime='2026-11-10T18:05:30';assert.equal(parseHddLogResult(result([local])).complete,false);
 const impossible=item();impossible.logDescriptor.StartDateTime='2026-02-31T18:05:30Z';assert.equal(parseHddLogResult(result([impossible])).complete,false);
});
test('08: explicit empty search is distinct from malformed, contradictory or unknown responses',()=>{
 const empty=search=>parseHddLogResult(search);
 assert.equal(empty(result([],'NO MATCHES')).state,'verified');
 for(const r of [result([item()],'NO MATCHES'),result([],'UNRECOGNIZED'),{CMSearchResult:{responseStatus:'true',responseStatusStrg:'OK',numOfMatches:0,matchList:{unknown:[]}}}])assert.throws(()=>empty(r));
 for(const count of ['',null,undefined]){const r=result([]);r.CMSearchResult.numOfMatches=count;assert.throws(()=>empty(r));}
});
test('08: loopback simulated firmware rejects legacy XML and accepts metaId; no retries on authentication failure',async()=>{
 let calls=0;const server=http.createServer((req,res)=>{let body='';req.on('data',x=>body+=x);req.on('end',()=>{calls++;assert.equal(req.method,'POST');assert.equal(req.url,'/ISAPI/ContentMgmt/logSearch');if(body.includes('<LogTypeList>')){res.statusCode=400;res.end('<ResponseStatus><statusCode>6</statusCode><subStatusCode>badXmlContent</subStatusCode></ResponseStatus>');return;}assert.match(body,/<metaId>log.std-cgi.com<\/metaId>/);assert.doesNotMatch(body,/LogTypeList/);res.end(readFileSync(new URL('./fixtures/hdd08-historical.xml',import.meta.url),'utf8'));});});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{const transport=createIsapiTransport({protocol:'http',ip:'127.0.0.1',port:server.address().port},{username:'fake',password:'fake'});await assert.rejects(()=>transport.searchLogs(buildHddLogSearch({format:'legacy'})),e=>e.category==='invalid_response');const p=await searchHddEvents(transport);assert.equal(p.state,'verified');assert.equal(p.events.length,0);assert.equal(calls,2);}finally{await new Promise(r=>server.close(r));}
 let attempts=0;const p=await searchHddEvents({searchLogs:async()=>{attempts++;throw Object.assign(Error(),{category:'authentication'});}});assert.equal(attempts,1);assert.equal(p.state,'unverified');assert.equal(p.complete,false);
 assert.match(buildHddLogSearch({format:'legacy'}),/<LogTypeList>/);assert.throws(()=>buildHddLogSearch({format:'arbitrary'}));
});
test('08: target-control wrapper propagates logs and rechecks authorization before every call, including revocation',async()=>{
 const source=readFileSync(new URL('../../deployment/linux/production-6530/tools/target-policy.cjs',import.meta.url),'utf8');let checks=0,calls=0,authorized=true;
 const context={module:{exports:{}},require,check:async()=>{checks++;if(!authorized)throw Error('revoked');}};
 // Only replace the guard dependency in this unit sandbox, never the source or server policy.
 vm.runInNewContext(source+'\nassertDatabaseTarget=check;',context);
 const transport=context.module.exports.transportFactory(()=>({searchLogs:async()=>{calls++;return {body:'fixture'};}}),()=>({}))({},{},{},{});
 await transport.searchLogs('one');await transport.searchLogs('two');authorized=false;await assert.rejects(()=>transport.searchLogs('three'),/revoked/);assert.equal(checks,3);assert.equal(calls,2);
});
test('08: managed HTTPS wrapper forwards logs with the same target validation and rejects changed policy',()=>{
 const source=readFileSync(new URL('../../deployment/linux/production-6530/tools/managed.cjs',import.meta.url),'utf8');let calls=0;
 const c={managedInventory:{version:1,approvalReference:'ETAPA_6.5.27',maxConcurrency:2,defaultIntervalSeconds:900,tcpTargets:[],isapiTargets:[{device_id:'1',ip:'172.168.108.8',port:443,protocol:'https',ca_file:'/etc/la-plata-it-monitor-pilot/private/trusted-dvr/1.pem',ca_sha256:'a'.repeat(64),approval_reference:'SIMULATED'}]}};
 const context={module:{exports:{}},require};vm.runInNewContext(source,context);const transport=context.module.exports.transportFactory(()=>({searchLogs:()=>++calls}),()=>c)({deviceId:'1',ip:'172.168.108.8',port:443,protocol:'https',caFile:c.managedInventory.isapiTargets[0].ca_file},{});
 assert.equal(transport.searchLogs('body'),1);c.managedInventory.isapiTargets=[];assert.throws(()=>transport.searchLogs('body'));assert.equal(calls,1);
});
