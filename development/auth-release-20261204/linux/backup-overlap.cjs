// Test harness only. Run after the integral rehearsal, never on production.
const fs=require('fs'),assert=require('assert/strict'),os=require('os');
const D='/opt/la-plata-it-monitor-pilot/candidates/auth-release-r1',U=require(D+'/update.cjs'),C=require(D+'/protected-context.cjs');
async function main(){
 assert.equal(os.hostname(),'monitor-phase11-lab');assert.equal(fs.readFileSync('/sys/class/dmi/id/sys_vendor','utf8').trim(),'QEMU');C.native();C.guard();
 assert.equal(JSON.parse(fs.readFileSync(U.WORK+'/INTEGRAL-RESULT.json')).passed,true);
 const service='la-plata-it-monitor-pilot-backup.service',timer='la-plata-it-monitor-pilot-backup.timer';
 C.run('/usr/bin/systemctl',['start','--no-block',service]);
 for(const end=Date.now()+30000;;){const state=C.run('/usr/bin/systemctl',['show',service,'-p','ActiveState','--value']);if(['active','activating'].includes(state))break;if(Date.now()>end)throw Error('actual_backup_overlap_not_observed');await new Promise(r=>setTimeout(r,100));}
 const started=Date.now(),samples=[];
 try{
  await U.quiesceBackup({run:(exe,args,...rest)=>{const a=[...args];if(a[0]==='show'&&a[1]===service)a[3]+=',MemoryPeak,MemoryCurrent';const s=C.run(exe,a,...rest);if(a[0]==='show')samples.push(Object.fromEntries(s.split('\n').map(x=>x.split('='))));return s;}});
  assert.ok(samples.some(x=>['active','activating'].includes(x.ActiveState)));assert.ok(Date.now()-started>=1000);
  assert.equal(fs.existsSync('/run/la-plata-it-monitor-pilot/backup.lock'),false);C.guard();
  fs.writeFileSync(U.WORK+'/BACKUP-OVERLAP-VERIFIED.json',JSON.stringify({at:new Date().toISOString(),passed:true,elapsedSeconds:(Date.now()-started)/1000,observedActive:true,samples,maximumObservedMemoryBytes:Math.max(...samples.map(x=>Number(x.MemoryPeak)||0)),lockCleared:true,productionModified:false},null,2),{flag:'wx',mode:0o600});
 }finally{C.run('/usr/bin/systemctl',['start',timer]);}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
