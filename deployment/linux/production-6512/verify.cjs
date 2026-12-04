// Verificacion offline: no instala, migra, abre sockets ni ejecuta el backend.
const fs=require('node:fs'),path=require('node:path');
const L=require('../lib.cjs');
const forbidden=/\.(?:node|exe|dll|so|dylib|pem|key|pfx|p12|cmd|ps1|bat)$/i;
function verify(root,{requireTargetRuntime=false}={}){
 const {manifest:m}=L.verifyBundle(root);
 if(m.deploymentStage!=='6.5.12'||m.installationApproved!==false||m.nativeValidation!=='pending'||m.monitoringEnabled!==false)throw Error('Metadatos de entrega invalidos');
 const files=m.files.map(f=>f.file);
 if(files.some(f=>forbidden.test(f)||f.split('/').some(p=>/^\.env(?:\.|$)/i.test(p))||f.split('/').some(p=>['.bin','frontend','desktop','lab','retiro-soporte','test','tests','fixtures','testing','__tests__'].includes(p))||/\.(test|spec)\./.test(f)))throw Error('Contenido no permitido');
 if(files.some(f=>f==='linux/manage.cjs'||f==='linux/templates/nginx.conf.template'||f==='linux/la-plata-it-monitor.service'))throw Error('Instalador o politica anterior no permitidos');
 for(const f of m.files){const data=fs.readFileSync(path.join(root,f.file));if(/^-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----\s*$/m.test(data.toString('utf8')))throw Error('Clave privada no permitida');}
  const secretNames=new Set(['backend.env','operator.json','migration.json','host-approval.json','pg_service.conf','.pgpass']);
 if(files.some(f=>secretNames.has(f.split('/').at(-1).toLowerCase())||/\.(dump|cms|pgpass)$/i.test(f)))throw Error('Configuracion o respaldo privado no permitido');
 const lock=JSON.parse(fs.readFileSync(path.join(root,'release/package-lock.json')));
 for(const p of Object.values(lock.packages)){if(p.hasInstallScript||p.os||p.cpu)throw Error('Dependencia requiere revision de plataforma');if(p.resolved){const u=new URL(p.resolved);if(u.origin!=='https://registry.npmjs.org'||u.username||u.password||!/^sha512-/.test(p.integrity||''))throw Error('Dependencia sin procedencia/integridad aprobada');}}
 const required=['linux/production-6512/units/la-plata-it-monitor.service','linux/production-6512/units/laplatamonitor.slice','linux/production-6512/guard.cjs','linux/production-6512/network.cjs','linux/postgresql/01-create.sql','linux/production-6512/INSTALLATION.md'];
 for(const f of required)if(!files.includes(f))throw Error('Paquete incompleto');
 const targetRuntime=process.platform==='linux'&&process.arch==='x64'&&/^v24\./.test(process.version);
 if(requireTargetRuntime&&!targetRuntime)throw Error('Se requiere Linux x64 y Node 24');
 return {deploymentStage:m.deploymentStage,id:m.id,files:files.length,schemaHash:m.schemaHash,integrityVerified:true,targetRuntime,installationApproved:false,monitoringEnabled:false,nativeValidation:'pending',storageGiBMinimumBeforeWalAndReserve:31,totalPlannedGiB:56};
}
function main(args){if(args.length<1||args.length>2||args.length===2&&args[1]!=='--require-target-runtime')throw Error('Argumentos no permitidos');return verify(path.resolve(args[0]),{requireTargetRuntime:args.length===2});}
module.exports={verify,main};if(require.main===module){try{console.log(JSON.stringify(main(process.argv.slice(2))));}catch{console.error('Paquete no aprobado. Revisar integridad, exclusiones y requisitos; no se realizaron cambios.');process.exitCode=1;}}