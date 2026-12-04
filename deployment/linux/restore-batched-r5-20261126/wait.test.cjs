const test=require('node:test'),assert=require('node:assert/strict'),{waitBackup}=require('./updater.cjs');
const state=(active,result='success',code='0')=>`ActiveState=${active}\nResult=${result}\nExecMainStatus=${code}`;
test('previously rehearsed migration, guardian gates and rollback bodies are unchanged',()=>{
 const fs=require('fs'),path=require('path');
 const old=fs.readFileSync(path.resolve(__dirname,'../monitoring-updater-20261126/updater.cjs'),'utf8');
 const next=fs.readFileSync(path.resolve(__dirname,'updater.cjs'),'utf8');
 for(const name of ['verifyPackage','integrity','legacy','bootHashes','unchangedProtections','unitStates','preflight','migrate','rollback','apply','start','verifyAfter','main']){
  const line=s=>s.split(/\r?\n/).find(l=>l.startsWith('function '+name+'(')||l.startsWith('async function '+name+'('));
  assert.ok(line(old),name);assert.equal(line(next),line(old),name);
 }
});
test('a real 22 minute backup is allowed without changing service resource limits',async()=>{
 let clock=0;await waitBackup(()=>state(clock<1320000?'active':'inactive'),async ms=>{clock+=ms},()=>clock);
 assert.equal(clock,1320000);
});
test('failed or unsuccessful backup never authorizes prepare',async()=>{
 for(const s of [state('failed'),state('inactive','exit-code','1'),state('inactive','success','1'),state('unknown')])
  await assert.rejects(()=>waitBackup(()=>s),/backup_/);
});
test('hung backup stops waiting at a fixed deadline',async()=>{
 let clock=0;await assert.rejects(()=>waitBackup(()=>state('active'),async ms=>{clock+=ms},()=>clock),/backup_incomplete/);
 assert.equal(clock,1830000);
});
