// Stored-only r5 API contracts for incident UI regressions; no device requests.
export function savedSignalEvidence(route,rows){
 const ids=[...new Set(rows.map(row=>String(row.device_id)))];
 if(route.startsWith('/inventory/dvr-overview?'))return {read_only:true,network_requests:0,total:1,branches:[{number:1,devices:ids.map(id=>({id,lifecycle_status:'active',observation:{check_id:1,checked_at:'2026-11-27T12:00:00Z',configuration_matches:true,source:'automatic'},monitoring:{enabled:true,effective:true,interval_seconds:900,method:'isapi'}}))}]};
 const match=route.match(/^\/devices\/(\d+)\/diagnostic-overview$/);
 if(match)return {read_only:true,network_requests:0,device:{id:match[1]},generated_at:'2026-11-27T12:00:00Z',cameras:[]};
 return null;
}
