// Isolated adapter replay with fictitious responses; never opens a socket or a database.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const jsonb=value=>Array.isArray(value)?value.map(jsonb):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort((a,b)=>Buffer.byteLength(a)-Buffer.byteLength(b)||Buffer.compare(Buffer.from(a),Buffer.from(b))).map(k=>[k,jsonb(value[k])])):value;
(async()=>{
 const {runHikvisionDiagnostic}=await import('../../../backend/src/adapters/recorders/hikvision/index.js');
 const {DiagnosticError}=await import('../../../backend/src/diagnostics/errors.js');const {PATHS}=await import('../../../backend/src/adapters/recorders/hikvision/transport.js');
 const identity={model:'FICTITIOUS',manufacturer:'Hikvision',serial_number:null,firmware_version:'V1',firmware_release_date:null,device_name:null};
 assert.deepEqual(jsonb(identity),identity);assert.notEqual(JSON.stringify(jsonb(identity)),JSON.stringify(identity));
 const variants=[];
 for(const persisted of [false,true]){
  let saved=null,operations=0;const cold=[],cycles=[];
  for(let cycle=0;cycle<288;cycle++){
   const calls=[],at=new Date(Date.parse('2026-11-15T00:00:00Z')+cycle*300000);
   const transport={async get(p){calls.push(p);operations++;if(p===PATHS.info)return {authenticated:true,body:'<DeviceInfo><model>FICTITIOUS</model><manufacturer>Hikvision</manufacturer><firmwareVersion>V1</firmwareVersion></DeviceInfo>'};if(p===PATHS.channels)throw new DiagnosticError('unsupported','fixture');if(p===PATHS.legacyChannels)return{authenticated:true,body:'<VideoInputChannelList><VideoInputChannel><id>1</id><resDesc>HD720P30</resDesc></VideoInputChannel></VideoInputChannelList>'};if(p===PATHS.storage)return {authenticated:true,body:'<HDDList><hdd><id>1</id><status>normal</status></hdd></HDDList>'};throw Error('Unexpected fictitious endpoint');},async searchLogs(){calls.push(PATHS.logSearch);operations++;throw new DiagnosticError('unsupported','fixture');}};
   const r=await runHikvisionDiagnostic({transport,source:'automatic',now:()=>at,cache:saved,cacheBinding:'a'.repeat(64)});
   saved=persisted?jsonb(r._cache):r._cache;assert.equal(r.device.authenticated,true);assert.equal(r.channels[0].state,'signal_present');assert.equal(r.storage.state,'normal');
   assert.ok(calls.includes(PATHS.legacyChannels));assert.ok(calls.includes(PATHS.storage));
   if(calls.includes(PATHS.channels))cold.push(cycle*5);
   if([0,11,12,13,71,72,73].includes(cycle))cycles.push({minute:cycle*5,calls,metrics:r.cache_metrics});
  }
  variants.push({persistence:persisted?'PostgreSQL_JSONB_key_order':'in_memory_key_order',cycles:288,logicalOperations:operations,routeProbeMinutes:cold,examples:cycles});
 }
 assert.equal(variants[0].routeProbeMinutes[1],360);assert.equal(variants[1].routeProbeMinutes[1],60);assert.ok(variants[1].logicalOperations>variants[0].logicalOperations);
 const report={passed:true,networkRequests:0,databaseWrites:0,productionModified:false,unchangedIdentityCanonicalEqual:true,jsonStringifyEqual:false,
   finding:'Object key order after JSONB persistence triggers identity-change invalidation at every 1h identity refresh; route/event 6h caches are invalidated early.',variants};
 fs.writeFileSync(path.join(__dirname,'CACHE-REPRODUCCION.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({passed:true,variants:variants.map(v=>({persistence:v.persistence,operations:v.logicalOperations,routeProbes:v.routeProbeMinutes.length,secondProbeMinute:v.routeProbeMinutes[1]})),networkRequests:0}));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
