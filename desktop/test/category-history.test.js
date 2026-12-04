import test from 'node:test';
import assert from 'node:assert/strict';
import {categoryHistoryTypes,readCategoryHistory,compareHistoryRows} from '../../frontend/js/category-history.js';
const query=extra=>new URLSearchParams({limit:'50',offset:'0',...extra});
const row=(id,type='clock',extra={})=>({id:String(id),problem_type:type,status:'resolved',priority:85,branch_number:1,first_detected_at:extra.first_detected_at||new Date(Date.UTC(2026,0,1,0,0,Number(BigInt(id)%100000n))).toISOString(),...extra});
test('category mappings cover both time and storage subtypes without restricting all-category history',()=>{
 assert.deepEqual(categoryHistoryTypes('time'),['clock','timezone']);assert.deepEqual(categoryHistoryTypes('storage'),['hdd','recording']);assert.deepEqual(categoryHistoryTypes('signal'),['signal']);assert.deepEqual(categoryHistoryTypes('offline'),['connection']);assert.equal(categoryHistoryTypes(''),null);assert.deepEqual(categoryHistoryTypes('time','manual'),[]);
});
test('single subtype preserves pagination and filters using the existing read endpoint',async()=>{
 const calls=[];const q=query({offset:'50',branch_number:'3',device_id:'11',origin:'automatic',status:'resolved'});
 const result=await readCategoryHistory(async route=>{calls.push(route);return {incidents:[row(51,'signal')],total:51};},q,'signal');
 const p=new URLSearchParams(calls[0].split('?')[1]);assert.equal(p.get('type'),'signal');for(const [k,v]of q)assert.equal(p.get(k),v);assert.equal(result.total,51);assert.equal(calls.length,1);
});
test('merged category has correct global pagination across 240 interleaved rows, with no omitted or duplicated IDs',async()=>{
 const records=Array.from({length:240},(_,i)=>row(i+1,i%2?'timezone':'clock'));
 const seen=[],calls=[];for(let offset=0;offset<240;offset+=50){
  const data=await readCategoryHistory(async route=>{calls.push(route);const q=new URLSearchParams(route.split('?')[1]),rows=records.filter(r=>r.problem_type===q.get('type'));assert.ok(Number(q.get('limit'))<=100);return {incidents:rows.slice(Number(q.get('offset')),Number(q.get('offset'))+Number(q.get('limit'))),total:rows.length};},query({offset:String(offset)}),'time');
  assert.equal(data.total,240);seen.push(...data.incidents.map(r=>Number(r.id)));
 }
 assert.deepEqual(seen,Array.from({length:240},(_,i)=>i+1));assert.equal(new Set(seen).size,240);assert.ok(calls.every(p=>p.startsWith('/incidents?')));
});
test('history ordering separates resolved state, priority and bigint ties; subtype selection avoids unnecessary union reads',async()=>{
 const same={first_detected_at:'2026-01-01T00:00:00Z'};assert.ok(compareHistoryRows(row('9007199254740993','clock',same),row('9007199254740992','clock',same))<0);
 const calls=[];await readCategoryHistory(async route=>{calls.push(route);return {incidents:[row(1,'hdd')],total:1};},query({type:'hdd'}),'storage');assert.equal(calls.length,1);assert.equal(new URLSearchParams(calls[0].split('?')[1]).get('type'),'hdd');
 const empty=await readCategoryHistory(()=>assert.fail('incompatible filter must not fetch'),query({type:'signal'}),'storage');assert.deepEqual(empty.incidents,[]);
});
test('malformed, incomplete or cancelled scoped reads never produce a misleading partial page',async()=>{
 await assert.rejects(readCategoryHistory(async()=>({incidents:[row(1,'signal')],total:1}),query(),'time'),/scoped history/);
 await assert.rejects(readCategoryHistory(async()=>({incidents:[],total:1}),query(),'storage'),/Incomplete/);
 let current=true;const result=await readCategoryHistory(async route=>{current=false;return {incidents:[],total:0};},query(),'time',()=>current);assert.equal(result,null);
});
