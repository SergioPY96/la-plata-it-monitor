import test from 'node:test';
import assert from 'node:assert/strict';
import {createMonitoringSecurityCheck} from '../src/monitoring/control.js';
import {createMonitoringService} from '../src/monitoring/service.js';

test('precondiciones seguras: clave externa, autorización administrativa y listas válidas',async()=>{
 const defaults={keyProvider:async()=>Buffer.alloc(32),tokenHash:()=>'a'.repeat(64),targets:()=>[],discoveryTargets:()=>[]};
 await createMonitoringSecurityCheck(defaults)();
 for(const options of [{keyProvider:async()=>Buffer.alloc(31)},{keyProvider:async()=>{throw Error('PRIVATE_KEY_PATH');}},{tokenHash:()=>null},{targets:()=>({all:true})},{discoveryTargets:()=>{throw Error('PRIVATE_IP');}}]){
  await assert.rejects(()=>createMonitoringSecurityCheck({...defaults,...options})(),error=>['credentials_unavailable','security_unavailable'].includes(error.category)&&!/PRIVATE/.test(error.message));
 }
});
test('PostgreSQL indisponible: inicio/getRuntime/tick seguros sin acceso a DVR ni habilitación implícita',async()=>{
 let deviceCalls=0;const db={async query(){throw Error('PRIVATE_DATABASE_ADDRESS');},async connect(){throw Error('PRIVATE_DATABASE_ADDRESS');}};
 const service=createMonitoringService(db,{diagnosticService:{run(){deviceCalls++;}},securityCheck:async()=>{},startupDelayMs:0,dispatchSpacingMs:0});
 try{await service.start();const state=await service.getRuntime();assert.equal(state.active,false);assert.equal(state.enabled,null);assert.equal(state.status,'blocked');assert.equal(state.reason,'database_unavailable');assert.doesNotMatch(JSON.stringify(state),/PRIVATE/);await service.tick();assert.equal(deviceCalls,0);await assert.rejects(()=>service.setRuntime(true),e=>e.category==='database_unavailable');}
 finally{await service.stop();}
});