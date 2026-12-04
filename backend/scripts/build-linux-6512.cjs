// Reutiliza buildRelease: npm ci offline, lock aprobado, sin scripts de instalacion.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {buildRelease,files,copy}=require('./build-vm-lab.cjs');
const approvedFiles=['lib.cjs','migrate.cjs','backup.cjs','health.cjs',
 'postgresql/01-create.sql','postgresql/02-policy.sql','templates/backend.env.template','templates/service.json','templates/migration.json.template','templates/operator.json.template','templates/pg_service.conf.template'];
function build(project,destination){
 project=fs.realpathSync(project);destination=path.resolve(destination);
 if(fs.existsSync(destination)||!path.basename(destination).startsWith('la-plata-linux-6512'))throw Error('La salida debe ser nueva y exclusiva de 6.5.12');
 const a=path.relative(destination,project),b=path.relative(project,destination);if(!a||!a.startsWith('..')&&!path.isAbsolute(a)||b==='')throw Error('Salida insegura');
 fs.mkdirSync(destination,{recursive:true});const release=path.join(destination,'release');buildRelease(project,release);
 // Los shims npm del puesto no se ejecutan ni se distribuyen en Linux.
 for(const file of files(release)){const rel=path.relative(release,file);if(rel.split(path.sep).includes('.bin')){if(rel.startsWith('..')||path.isAbsolute(rel))throw Error('Ruta fuera del release');fs.unlinkSync(file);}}
 const linux=path.join(project,'deployment/linux');
 for(const f of approvedFiles)copy(path.join(linux,f),path.join(destination,'linux',f));
 for(const dir of ['production-6512'])for(const file of files(path.join(linux,dir)))copy(file,path.join(destination,'linux',path.relative(linux,file)));
 for(const name of ['03-role-limits.sql','04-smoke-runtime.sql'])copy(path.join(linux,'production-658/postgresql',name),path.join(destination,'linux/postgresql',name));
 const entries=files(destination).map(f=>({file:path.relative(destination,f).split(path.sep).join('/'),sha256:crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')})).sort((a,b)=>a.file.localeCompare(b.file,'en'));
 const schemaHash=crypto.createHash('sha256').update(entries.filter(f=>f.file.startsWith('release/database/migrations/')).map(f=>f.file+':'+f.sha256).sort().join('\n')).digest('hex');
 const id=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z')+'-'+crypto.randomBytes(4).toString('hex');
 const manifest={stage:'6.5.5',deploymentStage:'6.5.12',id,schemaHash,installationApproved:false,nativeValidation:'pending',monitoringEnabled:false,files:entries};
 fs.writeFileSync(path.join(destination,'manifest.json'),JSON.stringify(manifest,null,2));
 return require('../../deployment/linux/production-6512/verify.cjs').verify(destination);
}
module.exports={build};if(require.main===module){try{console.log(JSON.stringify(build(path.resolve(__dirname,'../..'),process.argv[2]||path.resolve(__dirname,'../../artifacts/la-plata-linux-6512'))));}catch{console.error('No se genero una entrega aprobada: revisar cache offline, salida nueva y contenido permitido. No transferir salidas incompletas.');process.exitCode=1;}}