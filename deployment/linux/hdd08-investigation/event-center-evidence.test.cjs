const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const load=name=>JSON.parse(fs.readFileSync(path.join(__dirname,name),'utf8'));
test('Event Center: supplied Paraguay time maps to UTC and is inside the actual complete search',()=>{
 const r=load('event-center-window.json'),expected=new Date('2026-11-10T13:20:17-03:00').toISOString();assert.equal(expected,'2026-11-10T16:20:17.000Z');assert.equal(r.ivmsReference.historicalLogOrigin,false);
 for(const q of r.results){assert.ok(Date.parse(q.window.start)<Date.parse(expected));assert.ok(Date.parse(q.window.end)>Date.parse(expected));assert.equal(q.http,200);assert.equal(q.authenticated,true);}
});
test('Event Center: real 36-entry page parses without pretending it contains the SDK alarm',async()=>{
 const {parseHddLogResult}=await import(pathToFileURL(path.resolve(__dirname,'../../../backend/src/adapters/recorders/hikvision/hdd-events.js')));
 const q=load('event-center-window.json').results[0];const result=parseHddLogResult({CMSearchResult:{responseStatus:true,responseStatusStrg:q.responseStatus,numOfMatches:q.parsed.declared_count,matchList:{searchMatchItem:q.descriptors.map(logDescriptor=>({logDescriptor}))}}});
 assert.equal(result.received_count,36);assert.equal(result.complete,true);assert.deepEqual(result.events,[]);assert.equal(result.uninterpreted_count,undefined);
});
test('Event Center: live stream failure remains unverified and investigations never modify server/device data',()=>{
 const r=load('event-center-live.json');assert.equal(r.live.curlExit,52);assert.deepEqual(r.live.httpStatuses,[401]);assert.equal(r.live.xmlAlerts,0);assert.equal(r.live.verdict,'unverified');assert.equal(r.live.persistentSubscription,false);
 for(const name of ['event-center-window.json','event-center-initial.json','event-center-live.json']){const d=load(name);assert.equal(d.dbWrites,0);assert.equal(d.deviceWrites,0);assert.equal(d.installedToolsChanged,false);}
});
