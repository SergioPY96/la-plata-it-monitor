const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {buildRelease,files,copy}=require('./build-vm-lab.cjs');
// This legacy 6.5.5 delivery contains deployment tools, not the growing collection
// of live audit receipts, captures and experimental observers. Deny unknown areas.
const toolAreas=new Set(['templates','postgresql','production-658','production-6510','production-6511','production-6512','production-6516','production-6517','production-6518']);
function build(project,destination){
 project=fs.realpathSync(project);destination=path.resolve(destination);
 if(fs.existsSync(destination))throw Error('La salida debe ser nueva');
 const relative=path.relative(destination,project);if(!relative||!relative.startsWith('..')&&!path.isAbsolute(relative))throw Error('Salida no permitida');
 fs.mkdirSync(destination,{recursive:true});buildRelease(project,path.join(destination,'release'));
 // Operational reviews contain local shortcuts, receipts and screenshots, not deployment tools.
 for(const file of files(path.join(project,'deployment/linux')).filter(f=>{const parts=path.relative(path.join(project,'deployment/linux'),f).split(path.sep);return !parts.includes('lab')&&(parts.length===1||toolAreas.has(parts[0]));}))copy(file,path.join(destination,'linux',path.relative(path.join(project,'deployment/linux'),file)));
 const hashes=files(destination).map(file=>({file:path.relative(destination,file).split(path.sep).join('/'),sha256:crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')}));
 const schemaHash=crypto.createHash('sha256').update(hashes.filter(f=>f.file.startsWith('release/database/migrations/')).map(f=>f.file+':'+f.sha256).sort().join('\n')).digest('hex');
 const id=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z')+'-'+crypto.randomBytes(4).toString('hex');
 fs.writeFileSync(path.join(destination,'manifest.json'),JSON.stringify({stage:'6.5.5',id,schemaHash,files:hashes},null,2));return {destination,id,files:hashes.length,schemaHash};
}
module.exports={build};
if(require.main===module){try{console.log(JSON.stringify(build(path.resolve(__dirname,'../..'),process.argv[2]||path.resolve(__dirname,'../../artifacts/la-plata-linux-655'))));}catch{console.error('No se creó el paquete Linux; revisar salida nueva, lock y caché offline aprobada.');process.exitCode=1;}}
