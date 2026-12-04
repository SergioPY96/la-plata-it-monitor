import {fileURLToPath} from 'node:url';
import {loadServiceEnvironment,serviceEnvironmentKeys} from './environment.js';
import {serviceLogger} from './runtime.js';
const log=serviceLogger();let runtime,startup,terminating=false;
async function shutdown(failed=false){
 if(terminating)return;terminating=true;if(failed)log('service_fatal',{reason:'fatal'});
 const deadline=setTimeout(()=>{log('service_stop_timeout');process.exit(1);},45000);
 try{await startup;const clean=await runtime?.stop();clearTimeout(deadline);process.exit(failed||clean===false?1:0);}catch{clearTimeout(deadline);process.exit(1);}
}
process.once('uncaughtException',()=>void shutdown(true));process.once('unhandledRejection',()=>void shutdown(true));
for(const signal of ['SIGINT','SIGTERM',...(process.platform==='win32'?['SIGBREAK']:[])])process.once(signal,()=>void shutdown());
startup=(async()=>{
 const values=await loadServiceEnvironment(process.env.LAPLATA_SERVICE_CONFIG||'',fileURLToPath(new URL('../../../',import.meta.url)));
 for(const key of serviceEnvironmentKeys)process.env[key]=values[key];
 if(terminating)return;
 const {startServiceBackend}=await import('./runtime.js');runtime=await startServiceBackend({log});
})();
try{await startup;}catch{log('service_fatal',{reason:'service_configuration'});process.exitCode=1;}