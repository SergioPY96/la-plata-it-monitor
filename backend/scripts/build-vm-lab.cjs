const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
// npm's CLI wrappers differ by OS (.cmd/.ps1 vs symlinks). They are not used
// by the service. Remove the entire generated .bin directory before traversal;
// all remaining links are still rejected, without following their targets.
const forbidden=new Set(['test','tests','__tests__','fixtures','testing','frontend','desktop','.git','.bin']);
function files(root){const out=[];for(const entry of fs.readdirSync(root,{withFileTypes:true})){const p=path.join(root,entry.name);if(entry.isSymbolicLink())throw Error('No se admiten enlaces');if(entry.isDirectory())out.push(...files(p));else out.push(p);}return out;}
function prune(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,entry.name);if(entry.isSymbolicLink())throw Error('No se admiten enlaces');if(forbidden.has(entry.name)||/^\.env(?:\.|$)/.test(entry.name)||/\.(?:test|spec)\./.test(entry.name)){fs.rmSync(p,{recursive:entry.isDirectory(),force:true});}else if(entry.isDirectory())prune(p);}}
function copy(from,to){fs.mkdirSync(path.dirname(to),{recursive:true});fs.copyFileSync(from,to);}
function npmCli(nodeBinary=process.execPath){
 const directory=path.dirname(nodeBinary),candidates=[path.join(directory,'node_modules/npm/bin/npm-cli.js'),path.resolve(directory,'../lib/node_modules/npm/bin/npm-cli.js')];
 const cli=candidates.find(p=>fs.existsSync(p));if(!cli)throw Error('No se encontró npm junto a la instalación Node validada');return cli;
}
function buildRelease(project,release){
 const lock=JSON.parse(fs.readFileSync(path.join(project,'package-lock.json'))),pkg=JSON.parse(fs.readFileSync(path.join(project,'package.json')));
 for(const item of Object.values(lock.packages))if(item.resolved){const url=new URL(item.resolved);if(url.origin!=='https://registry.npmjs.org'||url.username||url.password)throw Error('Revisar procedencia del lock antes de empaquetar');}
 fs.mkdirSync(release,{recursive:true});
 fs.writeFileSync(path.join(release,'package.json'),JSON.stringify({name:pkg.name,version:pkg.version,private:true,type:'module',engines:pkg.engines,scripts:{start:'node backend/src/windows-service/entry.js'},dependencies:pkg.dependencies},null,2));
 copy(path.join(project,'package-lock.json'),path.join(release,'package-lock.json'));
 for(const file of files(path.join(project,'backend/src')))if(file.endsWith('.js'))copy(file,path.join(release,path.relative(project,file)));
 copy(path.join(project,'backend/scripts/migrate.js'),path.join(release,'backend/scripts/migrate.js'));
 for(const file of files(path.join(project,'database/migrations')))if(/^\d+_.*\.sql$/.test(path.basename(file)))copy(file,path.join(release,path.relative(project,file)));
 const npm=npmCli();
 const install=spawnSync(process.execPath,[npm,'ci','--omit=dev','--ignore-scripts','--offline','--no-audit','--no-fund'],{cwd:release,encoding:'utf8',windowsHide:true});
 if(install.status!==0)throw Error('Falta caché npm aprobada para empaquetado offline. No se genera un release incompleto.');
 prune(release);
 for(const file of files(release))if(/\.(pem|key|pfx|p12)$/i.test(file))throw Error('No se empaquetan claves o certificados');
 return release;
}
function build(project,destination){
 project=fs.realpathSync(project);destination=path.resolve(destination);if(fs.existsSync(destination))throw Error('La salida debe ser nueva.');
 const relative=path.relative(destination,project);if(!relative||!relative.startsWith('..')&&!path.isAbsolute(relative))throw Error('Salida inválida');
 const release=buildRelease(project,path.join(destination,'release'));
 for(const name of ['Manage-Service.ps1','ServiceTools.psm1','Test-ServiceHealth.ps1','Test-VmPrerequisites.ps1','THIRD-PARTY.md'])copy(path.join(project,'deployment/windows',name),path.join(destination,'management',name));
 for(const file of files(path.join(project,'deployment/windows/lab')))copy(file,path.join(destination,'lab',path.basename(file)));
 copy(path.join(project,'deployment/windows/VM-6.5.2.md'),path.join(destination,'LEER-PRIMERO.md'));
 for(const file of files(release)){const rel=path.relative(release,file);if(rel.split(path.sep).some(p=>forbidden.has(p))||/^\.env/.test(path.basename(file))||/\.(pem|key|pfx|p12)$/i.test(file))throw Error('Contenido no autorizado en el release');}
 const hashes=files(destination).map(file=>({file:path.relative(destination,file).split(path.sep).join('/'),sha256:crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')}));
 fs.writeFileSync(path.join(destination,'bundle-manifest.json'),JSON.stringify({stage:'6.5.2',labOnly:true,files:hashes},null,2));
 return {destination,files:hashes.length,releaseFiles:files(release).length};
}
module.exports={build,buildRelease,files,copy,npmCli};
if(require.main===module){try{console.log(JSON.stringify(build(path.resolve(__dirname,'../..'),process.argv[2]||path.resolve(__dirname,'../../artifacts/la-plata-vm-652'))));}catch{console.error('Paquete no creado. Revisar código, lock y caché; nunca copiar .env o node_modules operativos como alternativa.');process.exitCode=1;}}
