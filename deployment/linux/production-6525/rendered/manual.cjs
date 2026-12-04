const PRIVATE='/etc/la-plata-it-monitor-pilot/private';
function deny(message='Operación no permitida en el piloto manual.',status=403){return Object.assign(new Error(message),{category:'configuration',status});}
function approval(c,now=Date.now()){
 if(![1,2].includes(c?.version)||c.phase!=='manual_pilot'||!['blocked','https','protected_http'].includes(c.transport)||typeof c.approvalReference!=='string'||!c.approvalReference.trim()||/NOT_AUTHORIZED|REEMPLAZAR/.test(c.approvalReference)||c.version===1&&(!Number.isFinite(Date.parse(c.expiresAt))||Date.parse(c.expiresAt)<=now||Date.parse(c.expiresAt)>now+7*86400000))throw deny('Aprobación del piloto ausente o vencida.',503);
 if(c.version===2)require('./authorization.cjs').validateOperation(c,now);
 if(c.transport==='protected_http'&&(!/^(?:wg|tun|vti|ipsec)[A-Za-z0-9_.-]{1,12}$/.test(c.encryptedInterface||'')||typeof c.channelApprovalReference!=='string'||!c.channelApprovalReference.trim()||/NOT_AUTHORIZED|REEMPLAZAR/.test(c.channelApprovalReference)||!/^[a-f0-9]{64}$/.test(c.channelEvidenceSha256||'')))throw deny('El canal cifrado no cuenta con aprobación del servidor.',503);
 if(c.transport==='https'&&c.caFile!==PRIVATE+'/dvr-ca.pem')throw deny('CA del DVR no autorizada.',503);
 return {ip:'172.168.165.8',port:c.transport==='protected_http'?80:443,protocol:c.transport==='protected_http'?'http':'https',blocked:c.transport==='blocked'};
}
function environment(v,c){
 const target=approval(c);
 if(v.NODE_ENV!=='production'||v.HOST!==require('./client-access.cjs').configuration(c).bindAddress||v.PORT!=='9443'||v.PGHOST!=='127.0.0.1'||v.PGPORT!=='5432'||v.PGDATABASE!=='laplata_monitor_pilot'||v.PGUSER!=='lp_monitor_pilot_runtime')throw deny('Configuración exclusiva del piloto requerida.',503);
 const allowed=JSON.parse(v.ISAPI_ALLOWED_TARGETS||'[]'),discovery=JSON.parse(v.ISAPI_DISCOVERY_TARGETS||'[]');
 if(!Array.isArray(allowed)||allowed.length!==0||!Array.isArray(discovery)||discovery.length!==(target.blocked?0:1))throw deny('Destinos de piloto no válidos.',503);
 if(discovery.length){const e=discovery[0];if(e.branch_number!==65||e.ip!==target.ip||e.port!==target.port||e.protocol!==target.protocol||e.approval_reference!==c.approvalReference||target.protocol==='http'&&e.allow_insecure_http!==true||target.protocol==='https'&&e.ca_file!==c.caFile)throw deny('Destino no coincide con la aprobación.',503);}
 return target;
}
const writes=[['POST',/^\/api\/inventory\/branches$/],['POST',/^\/api\/devices$/],['PATCH',/^\/api\/devices\/[1-9]\d*$/],['POST',/^\/api\/inventory\/detections$/],['POST',/^\/api\/inventory\/detections\/[a-f0-9-]+\/confirm$/],['POST',/^\/api\/devices\/[1-9]\d*\/(?:credentials|diagnostics|recordings)$/]];
function gate(policyProvider){return (req,res,next)=>{try{const path=req.path;if(path.includes('%')||path.includes('//'))throw deny();if(['GET','HEAD','OPTIONS'].includes(req.method))return next();if(!writes.some(([method,re])=>method===req.method&&re.test(path)))throw deny();const target=approval(policyProvider());if(target.blocked&&/\/detections(?:\/|$)|\/(?:credentials|diagnostics|recordings)$/.test(path))throw deny('Diagnóstico bloqueado: falta transporte cifrado aprobado.',503);next();}catch(error){res.status(error.status===503?503:403).json({error:error.status===503?'Piloto bloqueado: revise la aprobación y el transporte seguro.':'Operación no permitida en el piloto manual.',category:'configuration'});}};}
function facade(base){
 const reject=async()=>{throw deny('El monitoreo automático está bloqueado en el piloto.');};
 async function getRuntime(){const r=await base.getRuntime();if(r.enabled!==false)throw deny('La base no confirma monitoreo deshabilitado.',503);return {...r,status:'disabled',active:false,persistent:false,automatic_allowed:false,pilot:true};}
 return {getRuntime,runtime:()=>({...base.runtime(),status:'disabled',active:false,automatic_allowed:false,pilot:true}),status:async id=>({...await base.status(id),runtime:await getRuntime()}),start:getRuntime,stop:()=>base.stop(),setRuntime:reject,configureBranch:reject,configureDevice:reject};
}
function transportFactory(factory,policyProvider){return (target,credentials,options)=>{const validate=()=>{const c=policyProvider(),t=approval(c);if(t.blocked||target.ip!==t.ip||target.port!==t.port||target.protocol!==t.protocol||t.protocol==='https'&&target.caFile!==c.caFile)throw deny('Transporte no autorizado para el piloto.',403);};validate();const inner=factory(target,credentials,options);return {get(...args){validate();return inner.get(...args);},search(...args){validate();return inner.search(...args);}};};}
module.exports={policyIdentity:require('./authorization.cjs').policyIdentity,approval,environment,gate,facade,transportFactory};
