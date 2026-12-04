// Root-approved, expiring policy in server inventory; never accepted from an API body.
// Existing target authorization/automaticPermit remain mandatory before every read.
export function channelListPilotAllowed(device,{source,targetSignature,now=Date.now()}={}){
 const p=device?.capabilities?.chanstatuslist_pilot;
 if(source!=='automatic'||device?.device_type!=='dvr'||device.lifecycle_status!=='active'||Number(device.branch_number)!==1||!p||typeof p!=='object'||Array.isArray(p))return false;
 if(p.version!==1||p.enabled!==true||p.scope!=='branch01_dvr'||p.device_id!==String(device.id)||p.branch_id!==String(device.branch_id)||p.target_signature!==targetSignature||!/^[a-f0-9]{64}$/.test(p.target_signature))return false;
 if(device.model!=='DS-7108HGHI-M1'||device.firmware_version!=='V4.83.610'||p.model!==device.model||p.firmware_version!==device.firmware_version)return false;
 if(typeof p.reference!=='string'||!/^CHANSTATUSLIST_BRANCH01_[A-Z0-9_]{1,80}$/.test(p.reference))return false;
 const utc=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(v)?Date.parse(v):NaN;
 const start=utc(p.approved_at),from=p.not_before===undefined?start:utc(p.not_before),end=utc(p.expires_at);
 // At most six hours of compatibility-cache waiting plus a two-hour active
 // window; neither deployment nor reboot can extend these absolute timestamps.
 return Number.isFinite(start)&&Number.isFinite(from)&&Number.isFinite(end)&&start<=now&&from>=start&&from<=now&&end>now&&end>from&&end-from<=7200000&&end-start<=28800000;
}
