// Propuesta ExecStartPre: solo lecturas a configuración externa y base exclusiva.
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{createRequire}=require('node:module');
function fail(){throw Error('Commissioning bloqueado; revisar configuración y estado exclusivo.');}
function verifyPolicy(policy,state){
 if(policy?.version!==1||!['empty','paused_import','operational'].includes(policy.phase)||state?.database!=='laplata_monitor_prod'||state?.role!=='lp_monitor_runtime'||typeof state.enabled!=='boolean')fail();
 if(!['devices','credentials','targets','leases','enabled_branches','enabled_devices'].every(k=>Number.isSafeInteger(state[k])&&state[k]>=0))fail();
 if(policy.phase==='operational'){if(typeof policy.approval_reference!=='string'||!policy.approval_reference.trim()||/NOT_AUTHORIZED|REEMPLAZAR/.test(policy.approval_reference))fail();return {startAllowed:true,phase:policy.phase,automaticActivation:false};}
 if(state.enabled||state.leases>0)fail();
 if(policy.phase==='empty'&&['devices','credentials','targets','enabled_branches','enabled_devices'].some(k=>state[k]!==0))fail();
 return {startAllowed:true,phase:policy.phase,monitoringEnabled:false};
}
function protectedFile(file){const s=fs.lstatSync(file);if(!s.isFile()||s.isSymbolicLink()||s.uid!==0||(s.mode&0o027))fail();return file;}
async function main(){
 if(process.platform!=='linux'||!/^v24\./.test(process.version))fail();
 const release=fs.realpathSync('/opt/la-plata-it-monitor/current'),privateRoot='/etc/la-plata-it-monitor/private';
 const policy=JSON.parse(fs.readFileSync(protectedFile(privateRoot+'/commissioning.json')));
 const {loadServiceEnvironment}=await import(pathToFileURL(path.join(release,'backend/src/windows-service/environment.js')).href);
 protectedFile(privateRoot+'/service.json');protectedFile(privateRoot+'/backend.env');
 const v=await loadServiceEnvironment(privateRoot+'/service.json',release);
 if(v.HOST!=='127.0.0.1'||v.PORT!=='8443'||v.PGHOST!=='127.0.0.1'||v.PGPORT!=='5432'||v.PGDATABASE!=='laplata_monitor_prod'||v.PGUSER!=='lp_monitor_runtime')fail();
 const {Client}=createRequire(release+'/package.json')('pg');
 const db=new Client({host:v.PGHOST,port:Number(v.PGPORT),database:v.PGDATABASE,user:v.PGUSER,password:v.PGPASSWORD,ssl:v.PGSSL==='true'?{rejectUnauthorized:true,...(v.PGSSL_CA_FILE?{ca:fs.readFileSync(v.PGSSL_CA_FILE)}:{})}:false,connectionTimeoutMillis:3000,query_timeout:5000});
 try{await db.connect();const row=(await db.query(`SELECT current_database() AS database,current_user AS role,
 (SELECT enabled FROM public.monitoring_control WHERE id=1) AS enabled,
 (SELECT count(*)::int FROM public.devices) AS devices,
 (SELECT count(*)::int FROM public.device_credentials) AS credentials,
 (SELECT count(*)::int FROM public.device_manual_isapi_targets WHERE revoked_at IS NULL) AS targets,
 (SELECT count(*)::int FROM public.device_monitoring WHERE lease_until>now()) AS leases,
 (SELECT count(*)::int FROM public.branches WHERE enabled) AS enabled_branches,
 (SELECT count(*)::int FROM public.devices WHERE enabled) AS enabled_devices`)).rows[0];verifyPolicy(policy,row);
 }finally{await db.end();}
 console.log(JSON.stringify({commissioningGuardPassed:true}));
}
module.exports={verifyPolicy,main};if(require.main===module)main().catch(()=>{console.error('Inicio bloqueado: commissioning no verificado.');process.exitCode=1;});
