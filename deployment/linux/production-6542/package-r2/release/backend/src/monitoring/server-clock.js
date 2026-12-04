import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const execute=promisify(execFile);let cached,pending;
export async function serverClockReference(){
 if(cached&&performance.now()-cached.at<30000)return cached.value;
 if(pending)return pending;
 pending=(async()=>{let synchronized=false,reason='reference_unavailable';
  if(process.platform==='linux')try{const {stdout}=await execute('/usr/bin/timedatectl',['show','--property=NTPSynchronized','--property=NTP'],{timeout:1500,maxBuffer:4096,windowsHide:true,env:{PATH:'/usr/bin:/bin',LC_ALL:'C'}});const fields=Object.fromEntries(stdout.trim().split(/\r?\n/).map(s=>s.split('=')));synchronized=fields.NTPSynchronized==='yes'&&fields.NTP==='yes';reason=synchronized?'ntp_synchronized':'server_not_synchronized';}catch{}
  const value={synchronized,source:'timedatectl',reason,checked_at:new Date().toISOString()};cached={at:performance.now(),value};return value;
 })().finally(()=>{pending=null});return pending;
}