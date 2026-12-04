import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {lightProbePlan,runRegisteredLightProbe,LIGHT_PROBE_POLICY} from '../src/monitoring/light-probes.js';
const device={id:'1',device_type:'router',lifecycle_status:'active',enabled:true,ip_address:'192.0.2.1',port:443,protocol:'https'};
const grants=[{device_id:'1',ip:'192.0.2.1',port:443,check_type:'tcp_connect',approval_reference:'TEST_ONLY_APPROVAL'}];
test('6516: importar/preparar sondas no inicia tareas; limites y destinos exactos',()=>{
 assert.equal(LIGHT_PROBE_POLICY.defaultIntervalSeconds,60);assert.equal(LIGHT_PROBE_POLICY.maxConcurrency,4);assert.equal(lightProbePlan(device,grants).interval_seconds,60);
 for(const row of [{enabled:false},{device_type:'unsupported'},{lifecycle_status:'replaced'},{ip_address:'127.0.0.1'},{port:null},{protocol:'udp'}])assert.throws(()=>lightProbePlan({...device,...row},grants));
 assert.throws(()=>lightProbePlan(device,[]));assert.throws(()=>lightProbePlan(device,[{...grants[0],ip:'192.0.2.2'}]));assert.throws(()=>lightProbePlan(device,grants,{interval_seconds:10}));
});
test('6516: TCP simulado no envia HTTP/credenciales ni declara salud fisica',async()=>{
 let options,destroyed=false;const result=await runRegisteredLightProbe(device,grants,{}, {connect:o=>{options=o;const socket=new EventEmitter();socket.destroy=()=>{destroyed=true;};queueMicrotask(()=>socket.emit('connect'));return socket;}});
 assert.deepEqual(options,{host:'192.0.2.1',port:443});assert.equal(result.state,'reachable');assert.equal(result.credentials_sent,false);assert.equal(result.application_bytes_sent,0);assert.equal(destroyed,true);
});
test('6516: destino no autorizado se rechaza antes de crear conexion',async()=>{
 let called=false;await assert.rejects(()=>runRegisteredLightProbe(device,[],{}, {connect(){called=true;}}),e=>e.status===403);assert.equal(called,false);
});
test('6516: errores de socket se normalizan sin exponer datos ni inventar recuperacion',async()=>{
 const result=await runRegisteredLightProbe(device,grants,{}, {connect:()=>{const s=new EventEmitter();s.destroy=()=>{};queueMicrotask(()=>s.emit('error',{code:'ECONNREFUSED',message:'SECRET_TEST_ONLY'}));return s;}});assert.equal(result.state,'unreachable');assert.equal(result.category,'ECONNREFUSED');assert.doesNotMatch(JSON.stringify(result),/SECRET/);
});