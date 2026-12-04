// Server-owned approval for an externally managed, owner-confirmed end-to-end VPN.
// Route checks do not independently prove encryption inside infrastructure gateways.
const fs=require('node:fs'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const FILE='/etc/la-plata-it-monitor-pilot/private/vpn65-approval.json';
const deny=()=>{throw Object.assign(Error('vpn_transport_unavailable'),{category:'configuration',status:503});};
function validate(c,e){
 const discovery=e.device_id===undefined;const a=discovery?c?.managedInventory?.vpnDiscoveryApprovals?.find(a=>a.branchNumber===e.branch_number&&a.ip===e.ip&&a.port===e.port):c?.managedInventory?.vpnApproval;
 if(!a||a.version!==1||a.state!=='active'||a.revokedAt!==null||a.mode!=='external_gateway_vpn'||a.assertion!=='owner_confirmed_end_to_end'||(discovery?(!Number.isInteger(a.branchNumber)||a.branchNumber<1||a.branchNumber>65||a.deviceId!=='discovery:'+a.branchNumber+':'+a.ip):(a.deviceId!=='1'||a.ip!=='172.168.165.8'))||a.port!==80||a.source!=='10.0.111.140'||a.interface!=='ens18'||a.gateway!=='10.0.111.1'||a.evidence_file!==(discovery?'/etc/la-plata-it-monitor-pilot/private/vpn-discovery-'+a.branchNumber+'-'+a.ip+'-'+a.port+'.json':FILE)||typeof a.reference!=='string'||!a.reference||a.reference.length>160||/[\r\n]/.test(a.reference)||!/^[a-f0-9]{64}$/.test(a.evidence_sha256||'')||!Number.isFinite(Date.parse(a.approvedAt)))deny();
 if((!discovery&&String(e.device_id)!==a.deviceId)||e.ip!==a.ip||e.port!==a.port||e.protocol!=='http'||e.allow_insecure_http!==true||e.transport_security!=='approved_vpn'||e.vpn_approval_reference!==a.reference||e.vpn_approval_sha256!==a.evidence_sha256||e.ca_file||e.ca_sha256)deny();
 return a;
}
function check(c,e,{fileSystem=fs,route=ip=>JSON.parse(execFileSync('/usr/sbin/ip',['-j','route','get',ip],{encoding:'utf8',timeout:2000,maxBuffer:32768,env:{PATH:'/usr/sbin:/usr/bin:/sbin:/bin',LANG:'C'}}))}={}){
 const a=validate(c,e);try{
  const st=fileSystem.lstatSync(a.evidence_file);if(!st.isFile()||st.isSymbolicLink()||st.uid!==0||(st.mode&0o027))deny();
  const bytes=fileSystem.readFileSync(a.evidence_file);if(crypto.createHash('sha256').update(bytes).digest('hex')!==a.evidence_sha256)deny();
  const proof=JSON.parse(bytes);for(const k of ['reference','assertion','deviceId','ip','port','source','interface','gateway','approvedAt'])if(proof[k]!==a[k])deny();if(proof.state!=='active')deny();
  const rows=route(a.ip);if(!Array.isArray(rows)||rows.length!==1)deny();const r=rows[0];if(r.dst!==a.ip||r.dev!==a.interface||r.gateway!==a.gateway||r.prefsrc!==a.source||r.type&&r.type!=='unicast')deny();
  return true;
 }catch{deny();}
}
module.exports={validate,check};