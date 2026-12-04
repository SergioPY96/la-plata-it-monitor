import {createHash} from 'node:crypto';
export function recordingPolicySignature(policy){return createHash('sha256').update(JSON.stringify(policy)).digest('hex');}
export function recordingHealth(channel,window,policy={mode:'motion',gap_minutes:60}){
 const common={mode:policy.mode,gap_minutes:policy.gap_minutes,absence_is_failure:false,gap_started_at:null};
 if(!window||channel.category&&channel.category!=='normal'||Math.abs(window.clock_difference_seconds||0)>120)return {...common,state:'unverified',reason:Math.abs(window?.clock_difference_seconds||0)>120?'clock_difference':'incomplete_or_error'};
 const end=Date.parse(window.end),last=Date.parse(channel.last_recording_end_at),valid=Number.isFinite(last)&&Number.isFinite(end),age=valid?Math.max(0,(end-last)/60000):null;
 if(valid&&last>end+120000)return {...common,state:'unverified',reason:'future_segment'};
 if(channel.state==='found'&&valid&&age<=policy.gap_minutes)return {...common,state:'recording_confirmed',reason:'segment_evidence',last_recording_end_at:channel.last_recording_end_at};
 const absent=channel.state==='not_found'&&channel.search_complete===true;
 if(policy.mode!=='continuous')return {...common,state:channel.state==='found'?'recording_found':absent?'no_recording_found':'unverified',reason:'motion_or_unknown_policy'};
 if(channel.state==='found'&&channel.latest_verified===true&&valid&&age>policy.gap_minutes)return {...common,state:'gap_confirmed',absence_is_failure:true,gap_started_at:channel.last_recording_end_at,reason:'no_newer_segment_in_verified_interval'};
 if(absent&&window.duration_minutes>=policy.gap_minutes)return {...common,state:'gap_confirmed',absence_is_failure:true,gap_started_at:window.start,reason:'complete_window_without_segments'};
 return {...common,state:'unverified',reason:'insufficient_coverage'};
}
