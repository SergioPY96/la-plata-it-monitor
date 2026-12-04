const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),P=require('./policy.cjs');
const instance=process.env.LAPLATA_LAB_INSTANCE||'updater019020';if(!/^updater019020(?:-[a-z0-9]{1,24})?$/.test(instance))throw Error('Invalid lab instance');
const dir=path.join(process.env.LOCALAPPDATA,'LaPlataMonitorLabs',instance,'input');if(fs.existsSync(dir))throw Error('Fresh lab input required');fs.mkdirSync(dir,{recursive:true});
const b=JSON.parse(zlib.gunzipSync(fs.readFileSync(__dirname+'/INSTALLED-BASELINE.json.gz')));if(!b.readOnly||b.secretsExported!==false||b.dvrRequests!==0||b.sqlQueries!==0)throw Error('Baseline export scope');
if(P.treeHash(b.manifest.files,'linux/')!==b.deployment.toolingHash||P.treeHash(b.manifest.files,'release/database/migrations/')!==P.FROM_SCHEMA)throw Error('Installed baseline hashes');
for(const r of b.manifest.files){if(! /^(release|linux)\/[A-Za-z0-9_@.+/=-]+$/.test(r.file)||r.file.split('/').some(x=>['','..','.'].includes(x)))throw Error('Unsafe installed path');const bytes=Buffer.from(b.content[r.file],'base64');if(P.digest(bytes)!==r.sha256)throw Error('Installed file hash');const out=path.join(dir,'installed',r.file);fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,bytes);}
fs.writeFileSync(dir+'/deployment.json',JSON.stringify(b.deployment,null,2));fs.writeFileSync(dir+'/installed-manifest.json',JSON.stringify(b.manifest,null,2));
const root=path.resolve(__dirname,'../../..'),pkg=root+'/artifacts/la-plata-linux-phase11-019-020-20261126-r1';fs.cpSync(pkg,dir+'/package',{recursive:true});
console.log(JSON.stringify({dir,installedFiles:b.manifest.files.length,toolingHash:b.deployment.toolingHash,sourcePreserved:true}));
