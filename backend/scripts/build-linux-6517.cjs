// Entrega 6517 con perfil de seguridad 6512 intacto. No instala ni contacta redes.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const base=require('./build-linux-6512.cjs'),{files,copy}=require('./build-vm-lab.cjs');
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
function build(project,destination){
 project=fs.realpathSync(project);destination=path.resolve(destination);
 if(fs.existsSync(destination)||!path.basename(destination).startsWith('la-plata-linux-6517'))throw Error('La salida debe ser nueva y exclusiva de 6.5.17');
 const parent=fs.realpathSync(path.dirname(destination));
 if(path.join(parent,path.basename(destination))!==destination)throw Error('No se admiten padres indirectos');
 const proof=JSON.parse(fs.readFileSync(path.join(project,'deployment/linux/production-6516/CHANGES.json')));
 const runtime=proof.files.filter(f=>f.file.startsWith('backend/src/')).map(f=>({...f,sha256:hash(path.join(project,f.file))}));
 if(proof.stage!=='6.5.16'||runtime.length<4)throw Error('Falta evidencia de fuentes 6516');
 require('./verify-client-provenance.cjs').verify(project);
 const staging=path.join(parent,'la-plata-linux-6512-for6517-'+crypto.randomBytes(8).toString('hex'));
 base.build(project,staging);
 for(const file of ['verify.cjs','PILOTO.md'])copy(path.join(project,'deployment/linux/production-6517',file),path.join(staging,'linux/production-6517',file));
 fs.writeFileSync(path.join(staging,'linux/production-6517/application.json'),JSON.stringify({applicationStage:'6.5.16',runtimeExtensionStage:'6.5.26',runtime,client:'Usar frontend/Tauri 6.5.16 del proyecto local; no se distribuye dentro del backend Linux.'},null,2));
 const m=JSON.parse(fs.readFileSync(path.join(staging,'manifest.json')));
 m.deliveryStage='6.5.17';m.applicationStage='6.5.16';m.realPilotApproved=false;
 m.files=files(staging).filter(f=>path.basename(f)!=='manifest.json'||path.dirname(f)!==staging).map(f=>({file:path.relative(staging,f).split(path.sep).join('/'),sha256:hash(f)})).sort((a,b)=>a.file.localeCompare(b.file,'en'));
 fs.writeFileSync(path.join(staging,'manifest.json'),JSON.stringify(m,null,2));
 require('../../deployment/linux/production-6517/verify.cjs').verify(staging);
 // Fallos dejan staging identificable para revisión; nunca borran una entrega aprobada.
 fs.renameSync(staging,destination);
 return require('../../deployment/linux/production-6517/verify.cjs').verify(destination);
}
module.exports={build};if(require.main===module){try{console.log(JSON.stringify(build(path.resolve(__dirname,'../..'),process.argv[2]||path.resolve(__dirname,'../../artifacts/la-plata-linux-6517'))));}catch(error){console.error('Entrega 6517 no generada; revisar fuentes fijadas, cache offline y salida nueva. No transferir un staging incompleto.');process.exitCode=1;}}
