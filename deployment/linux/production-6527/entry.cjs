// Perfil administrado 6527: inicia el motor; la habilitacion global sigue en PostgreSQL.
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{createRequire}=require('node:module');
const M=require('./managed.cjs'),C=require('./client-access.cjs');
async function start(){
 const release=fs.realpathSync('/opt/la-plata-it-monitor-pilot/current'),privateRoot='/etc/la-plata-it-monitor-pilot/private';
 const policy=()=>{const file=privateRoot+'/pilot.json';require('./profile/storage.cjs').securePath(file,{secret:true});const c=JSON.parse(fs.readFileSync(file));if(c.transport==='https')require('./profile/storage.cjs').securePath(c.caFile,{secret:true});return c;};
 const env=await import(pathToFileURL(release+'/backend/src/windows-service/environment.js').href);
 const values=await env.loadServiceEnvironment(privateRoot+'/service.json',release);M.environment(values,policy());for(const key of env.serviceEnvironmentKeys)process.env[key]=values[key];
 const runtime=await import(pathToFileURL(release+'/backend/src/windows-service/runtime.js').href),deps=await runtime.defaultServiceDependencies();
 const dbConfig=(await import(pathToFileURL(release+'/backend/src/config/env.js').href)).getDatabaseConfig();
 // Reserva una conexión del límite cinco para las guardias administrativas.
 const db=new (createRequire(release+'/package.json')('pg').Pool)({...dbConfig,max:4});
 
 const factory=M.transportFactory((await import(pathToFileURL(release+'/backend/src/adapters/recorders/hikvision/transport.js').href)).createIsapiTransport,policy);
 const diagnosticService=(await import(pathToFileURL(release+'/backend/src/diagnostics/service.js').href)).createDiagnosticService(db,{transportFactory:factory});
 const discoveryService=(await import(pathToFileURL(release+'/backend/src/inventory/discovery.js').href)).createDiscoveryService(db,{transportFactory:factory});
 const icmpProbe=(await import(pathToFileURL(release+'/backend/src/monitoring/icmp-probe.js').href)).runRegisteredIcmpProbe;
 const connectivityService=(await import(pathToFileURL(release+'/backend/src/monitoring/tcp-service.js').href)).createConnectivityService(db,{icmpProbe:(device,approvals,options,deps)=>icmpProbe(device,approvals,options,{...deps,pingBinary:M.validate(policy()).icmpExecution?.binary}),approvals:()=>{const m=M.validate(policy());return [...m.tcpTargets,...m.icmpTargets||[]];},securityCheck:async()=>{require('./profile/guard.cjs').attestation('la-plata-it-monitor-pilot.service');}});
 const monitoring=(await import(pathToFileURL(release+'/backend/src/monitoring/service.js').href)).createMonitoringService(db,{diagnosticService,connectivityService,securityCheck:async()=>{require('./profile/guard.cjs').attestation('la-plata-it-monitor-pilot.service');await deps.securityCheck();}}),original=deps.createApp,admin=C.administrator(deps.inventoryAdmin,policy),express=createRequire(release+'/package.json')('express');
 deps.createApp=()=>{const app=express();app.locals.database=db;app.locals.monitoring=monitoring;app.use(C.ingress(policy));app.use(deps.branchesCors(deps.allowedOrigins,{methods:['GET','POST','PATCH'],allowedHeaders:['Accept','Content-Type','Authorization']}));app.use(M.gate(()=>{require('./profile/guard.cjs').attestation('la-plata-it-monitor-pilot.service');const c=policy();M.environment(values,c);return c;}));app.use(original({database:db,inventoryAdmin:admin,monitoringService:monitoring,diagnosticService,discoveryService}));return app;};
 const security=deps.securityCheck;deps.securityCheck=async()=>{M.environment(values,policy());require('./profile/guard.cjs').attestation('la-plata-it-monitor-pilot.service');await security();};
 return runtime.startServiceBackend({dependencies:deps});
}
module.exports={start};if(require.main===module){let instance,stopping=false;const startup=start().then(value=>instance=value);const stop=async failed=>{if(stopping)return;stopping=true;const timer=setTimeout(()=>process.exit(1),45000);try{await startup;const clean=await instance.stop();clearTimeout(timer);process.exit(failed||!clean?1:0);}catch{clearTimeout(timer);process.exit(1);}};for(const s of ['SIGINT','SIGTERM'])process.once(s,()=>void stop(false));process.once('uncaughtException',()=>void stop(true));process.once('unhandledRejection',()=>void stop(true));startup.catch(()=>{console.error('Piloto no iniciado: configuración o protecciones no disponibles.');process.exitCode=1;});}
