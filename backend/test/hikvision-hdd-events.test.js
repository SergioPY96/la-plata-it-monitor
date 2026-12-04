import test from 'node:test';
import assert from 'node:assert/strict';
import {buildHddLogSearch,parseHddLogResult,searchHddEvents} from '../src/adapters/recorders/hikvision/hdd-events.js';
import {runHikvisionDiagnostic} from '../src/adapters/recorders/hikvision/index.js';
import {PATHS} from '../src/adapters/recorders/hikvision/transport.js';

const xml=(status='OK',content='HDD Read And Write Error Start',eventState='',declared=1)=>`<CMSearchResult><responseStatus>true</responseStatus><responseStatusStrg>${status}</responseStatusStrg><numOfMatches>${declared}</numOfMatches><matchList><matchElement><chanNo>0</chanNo><Time>2026-11-10T17:10:00-03:00</Time><type>Warning</type><content>${content}</content>${eventState?`<eventState>${eventState}</eventState>`:''}<diskID>1</diskID></matchElement></matchList></CMSearchResult>`;

test('HDD event search is a bounded read-only log query with a 24 hour window',()=>{
 const body=buildHddLogSearch({now:new Date('2026-11-10T18:00:00.000Z'),searchId:'12345678-1234-4234-8234-123456789abc'});
 assert.match(body,/<metaId>log.std-cgi.com<\/metaId>/);assert.match(body,/<searchResultPostion>0<\/searchResultPostion>/);assert.match(body,/<maxResults>100<\/maxResults>/);assert.match(body,/<startTime>2026-11-09T18:00:00Z<\/startTime>/);assert.doesNotMatch(body,/password|PUT|DELETE|192\.168\./i);
});

test('exact read/write error start is confirmed even when the current disk status says normal',()=>{
 const parsed=parseHddLogResult({CMSearchResult:{responseStatus:'true',responseStatusStrg:'OK',numOfMatches:'1',matchList:{matchElement:{Time:'2026-11-10T17:10:00-03:00',content:'HDD Read And Write Error Start',diskID:'1'}}}});
 assert.equal(parsed.state,'verified');assert.equal(parsed.events[0].code,'read_write_error');assert.equal(parsed.events[0].state,'failure');assert.equal(parsed.events[0].disk_id,'1');assert.match(parsed.events[0].fingerprint,/^[a-f0-9]{64}$/);
 const delayed=parseHddLogResult({CMSearchResult:{responseStatus:'true',responseStatusStrg:'OK',numOfMatches:'1',matchList:{matchElement:{Time:'2026-11-10T17:10:00-03:00',content:'HDD Read And Write Error Start',eventState:'inactive',diskID:'1'}}}});
 assert.equal(delayed.events[0].state,'failure','el estado actual inactive no borra el evento histórico explícito Start');
});

test('known HDD inactive/end evidence is a recovery transition; unrelated inactive events are ignored',()=>{
 assert.equal(parseHddLogResult({CMSearchResult:{responseStatus:'true',responseStatusStrg:'OK',numOfMatches:'1',matchList:{searchMatchItem:{eventType:'diskerror',eventState:'inactive',dateTime:'2026-11-10T17:10:00Z'}}}}).events[0].state,'recovery');
 const unrelated=parseHddLogResult({CMSearchResult:{responseStatus:'true',responseStatusStrg:'OK',numOfMatches:'1',matchList:{matchElement:{Time:'2026-11-10T17:10:00Z',type:'Alarm',content:'Video Loss Start',eventState:'inactive'}}}});assert.deepEqual(unrelated.events,[]);
 assert.equal(parseHddLogResult({CMSearchResult:{responseStatus:'true',responseStatusStrg:'OK',numOfMatches:'1',matchList:{matchElement:{Time:'2026-11-10T17:10:00Z',content:'HDD Read And Write Error End',diskID:'1'}}}}).events[0].state,'recovery');
});

test('MORE pages preserve confirmed events but remain partial; invalid and count-mismatched logs cannot prove normality',()=>{
 const partial=parseHddLogResult(JSON.parse(JSON.stringify({CMSearchResult:{responseStatus:true,responseStatusStrg:'MORE',numOfMatches:293,matchList:{matchElement:{Time:'2026-11-10T17:10:00Z',content:'HDD Read And Write Error Start'}}}})));
 assert.equal(partial.state,'partial');assert.equal(partial.complete,false);assert.equal(partial.events[0].state,'failure');
 const mismatch=parseHddLogResult(JSON.parse(JSON.stringify({CMSearchResult:{responseStatus:true,responseStatusStrg:'OK',numOfMatches:2,matchList:{matchElement:{Time:'2026-11-10T17:10:00Z',content:'Normal'}}}})));assert.equal(mismatch.complete,false);
 assert.throws(()=>parseHddLogResult({Unexpected:[]}));assert.equal(parseHddLogResult({CMSearchResult:{responseStatus:true,responseStatusStrg:'OK',numOfMatches:1,matchList:{matchElement:{content:'HDD Read And Write Error Start'}}}}).state,'partial');
});

test('unsupported/authentication failures are unverified and never interpreted as healthy',async()=>{
 for(const category of ['unsupported','authentication','timeout']){const result=await searchHddEvents({async searchLogs(){throw Object.assign(new Error('SIMULATED_ONLY'),{category});}},{now:new Date('2026-11-10T18:00:00Z')});assert.equal(result.state,'unverified');assert.equal(result.complete,false);assert.deepEqual(result.events,[]);}
 const result=await searchHddEvents({},{});assert.equal(result.state,'unverified');assert.equal(result.reason,'endpoint_unavailable');
});

test('diagnóstico marca una falla HDD histórica aunque la lectura puntual diga normal; endpoint no disponible queda no verificable',async()=>{
 const calls=[],transport={async get(path){calls.push(path);if(path===PATHS.info)return {authenticated:true,body:'<DeviceInfo><model>SIMULATED</model></DeviceInfo>'};if(path===PATHS.channels)return {authenticated:true,body:JSON.stringify({ChanStatus:[{chanNo:1,online:1,signal:0}]})};if(path===PATHS.storage)return {authenticated:true,body:'<Storage><hddList><hdd><id>1</id><status>ok</status></hdd></hddList></Storage>'};throw new Error('consulta inesperada');},async searchLogs(body){calls.push(PATHS.logSearch);assert.match(body,/<metaId>/);return {authenticated:true,body:xml()};}};
 const result=await runHikvisionDiagnostic({transport});assert.equal(result.storage.state,'normal');assert.equal(result.storage.hdd_events.events[0].code,'read_write_error');assert.equal(result.status,'critical');assert.ok(calls.includes(PATHS.logSearch));
 const unavailable={...transport,searchLogs:undefined};const noLogs=await runHikvisionDiagnostic({transport:unavailable});assert.equal(noLogs.storage.state,'normal');assert.equal(noLogs.storage.hdd_events.state,'unverified');assert.equal(noLogs.storage.hdd_events.reason,'endpoint_unavailable');
});
