// Public source only. No profiles, credentials, packages or recordings.
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'../../..'),base=path.join(process.env.LOCALAPPDATA,'LaPlataMonitorLabs/phase11'),stage=path.join(base,'proof-closure');
const selected=new Set();
function inspect(value){if(!value||typeof value!=='object')return;for(const [key,item] of Object.entries(value)){if(['file','snapshot'].includes(key)&&typeof item==='string'&&/^(?:design|desktop-preview)\/[A-Za-z0-9_./-]+$/.test(item))selected.add(item);else if(typeof item==='object')inspect(item);}}
for(const name of fs.readdirSync(path.join(root,'backend/scripts')).filter(n=>/^verify-.*\.cjs$/.test(n))){const mod=require(path.join(root,'backend/scripts',name));inspect(mod);}
for(const name of ['CLIENT-SUCCESSION.json','RUNTIME-SUCCESSION.json'])inspect(JSON.parse(fs.readFileSync(path.join(root,'deployment/linux/phase11-review',name))));
for(const file of selected){if(!/\.(?:html|css|js|cjs|json|rs|toml)$/.test(file)||file.split('/').includes('..'))throw Error('Unexpected proof source');const dest=path.join(stage,file);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(path.join(root,file),dest);}
const result=spawnSync('tar.exe',['-czf',path.join(base,'proof-closure.tar.gz'),'-C',stage,...new Set([...selected].map(n=>n.split('/')[0]))],{stdio:'ignore',windowsHide:true,timeout:60000});if(result.status!==0)throw Error('Proof tar failed');console.log(JSON.stringify({files:selected.size,archive:path.join(base,'proof-closure.tar.gz')}));
