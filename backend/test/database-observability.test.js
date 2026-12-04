import test from 'node:test';import assert from 'node:assert/strict';import {EventEmitter} from 'node:events';
import {observeDatabase,withTransaction} from '../src/db/observability.js';
import {requestTrace} from '../src/diagnostics/request-trace.js';
test('bounded database acquisition, metrics and callbacks do not expose private errors',async()=>{
 let finish;const pool=new EventEmitter();pool.connect=()=>new Promise(r=>finish=r);const events=[],metrics=observeDatabase(pool,{maxWaiting:1,onEvent:e=>events.push(e)});
 assert.equal(observeDatabase(pool),metrics);const a=pool.connect();await assert.rejects(()=>pool.connect(),e=>e.code==='DB_QUEUE_FULL');let released=0;finish({release(){released++;}});const client=await a;client.release();client.release();assert.equal(released,1);assert.equal(metrics().pending,0);assert.equal(metrics().rejected,1);assert.deepEqual(events,[{event:'database_acquire_rejected',reason:'queue_limit'}]);
});
test('failed rollback destroys the client; successful rollback releases exactly once',async()=>{
 for(const broken of [false,true]){const client=new EventEmitter(),released=[];client.release=e=>released.push(e);client.query=async sql=>{if(sql==='WORK'||broken&&sql==='ROLLBACK')throw Error('PRIVATE_SQL');};await assert.rejects(()=>withTransaction({connect:async()=>client},c=>c.query('WORK')));assert.equal(released.length,1);assert.equal(!!released[0],broken);assert.equal(client.listenerCount('error'),0);}
});
test('pool callbacks have bounded waits and release accounting',async()=>{
 const pool=new EventEmitter();let done;pool.connect=callback=>{done=callback;};const metrics=observeDatabase(pool);let release;pool.connect((error,client,callback)=>{assert.equal(error,null);release=callback;});done(null,{},()=>{});release();release();assert.equal(metrics().acquired,1);assert.equal(metrics().released,1);assert.equal(metrics().pending,0);
});

test('callback clients and callback release share one counter, as required by pg-pool.query',()=>{
 const pool=new EventEmitter();let physicalReleases=0;
 pool.connect=callback=>{const client={release(){physicalReleases++;}};callback(null,client,client.release);};
 const metrics=observeDatabase(pool);
 for(let i=0;i<3;i++)pool.connect((error,client,release)=>{assert.equal(error,null);assert.equal(client.release,release);client.release();release();});
 assert.equal(physicalReleases,3);assert.equal(metrics().acquired,3);assert.equal(metrics().released,3);assert.equal(metrics().pending,0);
});
test('request tracing distinguishes no request, unknown transport and real physical exchanges',async()=>{
 const none=requestTrace();assert.deepEqual(none.details(),{real_device_query:false,request_count:0,logical_request_count:0,authenticated_response:false});
 const uncertain=requestTrace();await assert.rejects(()=>uncertain.call({get:async()=>{throw Error('PRIVATE');}},'get'));assert.equal(uncertain.details().real_device_query,null);assert.equal(uncertain.details().request_count,null);
 const real=requestTrace();await real.call({get:async()=>{real.onRequest();real.onRequest();return {body:'ok'};}},'get');assert.equal(real.details().request_count,2);assert.equal(real.details().real_device_query,true);
});
