const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {buildRelease,files,copy}=require('./build-vm-lab.cjs');
function build(project,destination){
 project=fs.realpathSync(project);destination=path.resolve(destination);
 if(fs.existsSync(destination))throw Error('La salida debe ser nueva');
 const relative=path.relative(destination,project);if(!relative||!relative.startsWith('..')&&!path.isAbsolute(relative))throw Error('Salida no permitida');
 fs.mkdirSync(destination,{recursive:true});buildRelease(project,path.join(destination,'release'));
 // Operational reviews contain local shortcuts, receipts and screenshots, not deployment tools.
 for(const file of files(path.join(project,'deployment/linux')).filter(f=>{const parts=path.relative(path.join(project,'deployment/linux'),f).split(path.sep);return !parts.includes('lab')&&!parts[0].endsWith('-review')&&!/^production-(?:6519|6520|6521|6522|6523|6524|6525|6526|6527|6528|6529|6530|6531|6532|6533|6534|6535|6536|6537|6542)$/.test(parts[0]);}))copy(file,path.join(destination,'linux',path.relative(path.join(project,'deployment/linux'),file)));
 const hashes=files(destination).map(file=>({file:path.relative(destination,file).split(path.sep).join('/'),sha256:crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')}));
 const schemaHash=crypto.createHash('sha256').update(hashes.filter(f=>f.file.startsWith('release/database/migrations/')).map(f=>f.file+':'+f.sha256).sort().join('\n')).digest('hex');
 const id=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z')+'-'+crypto.randomBytes(4).toString('hex');
 fs.writeFileSync(path.join(destination,'manifest.json'),JSON.stringify({stage:'6.5.5',id,schemaHash,files:hashes},null,2));return {destination,id,files:hashes.length,schemaHash};
}
module.exports={build};
if(require.main===module){try{console.log(JSON.stringify(build(path.resolve(__dirname,'../..'),process.argv[2]||path.resolve(__dirname,'../../artifacts/la-plata-linux-655'))));}catch{console.error('No se creó el paquete Linux; revisar salida nueva, lock y caché offline aprobada.');process.exitCode=1;}}
