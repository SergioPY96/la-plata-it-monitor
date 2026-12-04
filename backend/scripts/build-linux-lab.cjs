const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {files}=require('./build-vm-lab.cjs');
const L=require('../../deployment/linux/lib.cjs');
const SOURCE_ZIP='0131DD12B87710F125373EFFADE12858566874C3A7E4CFF5B1DD54053FEDEE64';
const SOURCE_MANIFEST='D2C3E19A85580C1D195B83C699464856DF4727BC0318CCF7DAC55CBC75A072D8';
const TESTS=['backend/test/windows-service.integration.test.js','backend/test/linux-deployment.integration.test.js','backend/test/monitoring-persistence.integration.test.js','backend/scripts/test-replacement.cjs'];
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
function build(project,destination){
 project=fs.realpathSync(project);destination=path.resolve(destination);
 if(fs.existsSync(destination))throw Error('La salida debe ser nueva');
 const rel=path.relative(destination,project);if(!rel||!rel.startsWith('..')&&!path.isAbsolute(rel))throw Error('Salida no permitida');
 if(hash(path.join(project,'artifacts/la-plata-linux-655.zip')).toUpperCase()!==SOURCE_ZIP)throw Error('ZIP 655 no aprobado');
 const source=path.join(project,'artifacts/la-plata-linux-655');L.verifyBundle(source);
 if(hash(path.join(source,'manifest.json')).toUpperCase()!==SOURCE_MANIFEST)throw Error('Manifiesto 655 distinto del auditado');
 for(const f of files(path.join(source,'release/backend/src')))if(hash(f)!==hash(path.join(project,path.relative(path.join(source,'release'),f))))throw Error('Backend modificado; requiere nueva auditoría');
 fs.mkdirSync(destination,{recursive:true});fs.cpSync(source,path.join(destination,'bundle'),{recursive:true});
 fs.cpSync(path.join(project,'deployment/linux/lab'),path.join(destination,'native'),{recursive:true});fs.copyFileSync(path.join(project,'deployment/linux/VALIDACION-656.md'),path.join(destination,'native/VALIDACION-656.md'));
 for(const name of TESTS){const target=path.join(destination,'tests',name);fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(path.join(project,name),target);}
 const entries=files(destination).map(f=>({file:path.relative(destination,f).split(path.sep).join('/'),sha256:hash(f)}));
 fs.writeFileSync(path.join(destination,'native-manifest.json'),JSON.stringify({stage:'6.5.6',sourceZipSha256:SOURCE_ZIP,sourceManifestSha256:SOURCE_MANIFEST,files:entries},null,2));
 return {destination,files:entries.length,sourceZipUnchanged:true,realSecretsIncluded:false,requiresLinuxExecution:true};
}
module.exports={build,SOURCE_ZIP,SOURCE_MANIFEST,TESTS};
if(require.main===module){try{console.log(JSON.stringify(build(path.resolve(__dirname,'../..'),process.argv[2]||path.resolve(__dirname,'../../artifacts/la-plata-linux-656-lab'))));}catch{console.error('No se generó el paquete de ensayo; revisar fuentes 655 aprobadas y salida nueva.');process.exitCode=1;}}
