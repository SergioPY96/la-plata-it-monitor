import {advanceRecordingInterruption} from '../diagnostics/recording-interruption.js';

// No database, transport, incident writer or scheduler dependency. Authorization
// must be supplied by a trusted caller; disabled and denied by default.
export function createRecordingInterruptionShadow({enabled=false,authorize=()=>false,deviceIds=[],expiresAt=0,now=()=>Date.now(),maxRecords=256,maxBytes=1048576,retentionMs=86400000,maxChannels=1024,setTimer=setTimeout,clearTimer=clearTimeout}={}){
 if(!Number.isInteger(maxRecords)||maxRecords<1||maxRecords>256||!Number.isInteger(maxBytes)||maxBytes<256||maxBytes>1048576||!Number.isFinite(retentionMs)||retentionMs<=0||retentionMs>86400000||!Number.isInteger(maxChannels)||maxChannels<1||maxChannels>1024||!Array.isArray(deviceIds)||deviceIds.some(id=>!/^[1-9]\d{0,18}$/.test(String(id))))throw Error('invalid_shadow_limits');
 const devices=new Set(deviceIds.map(String)),states=new Map();let records=[],bytes=0,timer;
 const alive=()=>enabled&&Number.isFinite(expiresAt)&&expiresAt>now()&&expiresAt-now()<=86400000;
 function arm(){if(timer!==undefined)clearTimer(timer);timer=undefined;if(!alive())return;const due=Math.min(expiresAt,records.length?records[0].at+retentionMs+1:expiresAt);timer=setTimer(prune,Math.max(1,due-now()));timer?.unref?.();}
 function prune(){if(!alive()){states.clear();records=[];bytes=0;if(timer!==undefined)clearTimer(timer);timer=undefined;return;}while(records.length&&now()-records[0].at>retentionMs){bytes-=records.shift().bytes;}arm();}
 function permitted(frame){try{return alive()&&devices.has(String(frame.deviceId))&&authorize(frame)===true;}catch{return false;}}
 return {
  observe(frame){prune();if(!frame||!['deviceId','channelId','checkId'].every(k=>/^[1-9]\d{0,18}$/.test(String(frame[k]))))return {accepted:false,reason:'invalid_shadow_scope'};
   if(!permitted(frame)){states.delete(String(frame.deviceId)+':'+String(frame.channelId));return {accepted:false,reason:'shadow_disabled_or_not_authorized'};}
   const key=String(frame.deviceId)+':'+String(frame.channelId);if(!states.has(key)&&states.size>=maxChannels)return {accepted:false,reason:'shadow_state_capacity'};
   const output=advanceRecordingInterruption(states.get(key),frame,{now:now()});if(output.state)states.set(key,output.state);
   // Explicit allowlist: never copy a frame, policy reference, raw response, URL,
   // credentials or unrelated DVR fields into diagnostics/export.
   const record={at:now(),deviceId:String(frame.deviceId),channelId:String(frame.channelId),checkId:/^[1-9]\d{0,18}$/.test(String(frame.checkId))?String(frame.checkId):null,state:output.assessment.state,reason:output.assessment.reason,incidentOpen:output.state?.open===true,failureConfirmations:output.state?.failures||0,recoveryConfirmations:output.state?.successes||0,wouldTransition:output.transition?.type||null};
   const size=Buffer.byteLength(JSON.stringify(record));if(size>maxBytes)return {accepted:true,assessment:output.assessment,state:output.state,transition:output.transition,recorded:false};
   while(records.length&&(records.length>=maxRecords||bytes+size>maxBytes)){bytes-=records.shift().bytes;}records.push({at:record.at,bytes:size,value:record});bytes+=size;arm();
   return {accepted:true,...output,recorded:true};
  },
  export(){prune();return {enabled:alive(),readOnly:true,incidentWrites:0,networkRequests:0,retainedBytes:bytes,records:records.map(r=>({...r.value}))};},
  status(){prune();return {enabled:alive(),channels:states.size,records:records.length,bytes,expiresAt};},
  revoke(){enabled=false;prune();},
 };
}
