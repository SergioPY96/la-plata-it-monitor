// Una peticion ICMP por trabajo; sin shell, DNS, credenciales ni privilegios nuevos.
import {spawn} from 'node:child_process';
import {lightProbePlan} from './light-probes.js';
export async function runRegisteredIcmpProbe(device,approvals,options={}, {start=spawn,signal,pingBinary='/usr/bin/ping'}={}) {
 if(!['/usr/bin/ping','/opt/la-plata-it-monitor-pilot/tools/production-6518/icmp-ping'].includes(pingBinary))throw Error('Unapproved ICMP executable');
 const plan=lightProbePlan(device,approvals,{...options,check_method:'icmp_echo'}),started=new Date(),mono=performance.now();
 return new Promise(resolve=>{
  let settled=false,child,timer,text='',overflow=false;
  function finish(state,category,latency){if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);if(child&&child.exitCode===null)child.kill('SIGKILL');resolve({device_id:plan.device_id,check_type:'icmp_echo',state,category,started_at:started.toISOString(),finished_at:new Date().toISOString(),rtt_ms:latency??null,latency_ms:latency===undefined?Math.max(0,Math.round(performance.now()-mono)):Math.round(latency),credentials_sent:false,application_bytes_sent:0,echo_requests:child?1:0});}
  function abort(){finish('unverified','interrupted');}if(signal?.aborted){abort();return;}signal?.addEventListener('abort',abort,{once:true});
  timer=setTimeout(()=>finish('unverified','probe_deadline'),plan.timeout_ms+250);
  try{
   child=start(pingBinary,['-4','-n','-c','1','-W',String(plan.timeout_ms/1000),'-w',String(Math.ceil(plan.timeout_ms/1000)),plan.ip],{shell:false,windowsHide:true,env:{PATH:'/usr/bin:/bin',LANG:'C',LC_ALL:'C'},stdio:['ignore','pipe','pipe']});
   const collect=b=>{if(text.length+b.length>8192){overflow=true;finish('unverified','invalid_response');return;}text+=b.toString('utf8');};child.stdout.on('data',collect);child.stderr.on('data',collect);
   child.on('error',()=>finish('unverified','probe_unavailable'));
   child.on('close',code=>{if(overflow)return;if(/Operation not permitted|Permission denied|cap_net_raw|socket:.*not permitted/i.test(text))return finish('unverified','probe_permission');
    const count=/1 packets? transmitted,\s*(\d+) (?:packets? )?received/.exec(text);
    if(code===0&&count&&count[1]==='1'){const rtt=/time[=<]([\d.]+)\s*ms/.exec(text);return finish('reachable','icmp_reply',rtt?Math.round(Number(rtt[1])*1000)/1000:undefined);}
    if(code===1&&count&&count[1]==='0')return finish('unreachable','icmp_no_reply');
    finish('unverified','probe_invalid_response');
   });
  }catch{finish('unverified','probe_unavailable');}
 });
}
