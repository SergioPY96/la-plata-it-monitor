const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),https=require('node:https'),{spawnSync}=require('node:child_process');
const ROOT='/opt/la-plata-it-monitor-pilot',PRIVATE='/etc/la-plata-it-monitor-pilot/private',ADMIN='/etc/la-plata-it-monitor-pilot/admin',UNIT='la-plata-it-monitor-pilot.service';
const digest=data=>crypto.createHash('sha256').update(data).digest('hex');
function fail(){throw Error('Validación Linux rechazada. Revisar checklist protegido; no se muestran secretos.');}
function list(root){const out=[];for(const e of fs.readdirSync(root,{withFileTypes:true})){const f=path.join(root,e.name);if(e.isSymbolicLink())fail();if(e.isDirectory())out.push(...list(f));else if(e.isFile())out.push(f);else fail();}return out;}
function verifyBundle(root){
 root=fs.realpathSync(root);const m=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'),'utf8'));
 if(m.stage!=='6.5.5'||!/^\d{8}T\d{6}Z-[a-f0-9]{8}$/.test(m.id)||!Array.isArray(m.files)||m.files.length>5000)fail();
 const seen=new Set();for(const item of m.files){if(!/^(release|linux)\/[A-Za-z0-9_@.+/=-]+$/.test(item.file)||item.file.split('/').some(p=>p==='..'||p==='.'||p===''||/^\.env(?:\.|$)/.test(p))||seen.has(item.file)||!/^[a-f0-9]{64}$/.test(item.sha256))fail();seen.add(item.file);const f=path.join(root,...item.file.split('/'));if(fs.realpathSync(f)!==f||digest(fs.readFileSync(f))!==item.sha256)fail();}
 const actual=list(root).map(f=>path.relative(root,f).split(path.sep).join('/')).filter(f=>f!=='manifest.json');if(actual.length!==seen.size||actual.some(f=>!seen.has(f)))fail();
 const hash=digest(m.files.filter(f=>f.file.startsWith('release/database/migrations/')).map(f=>f.file+':'+f.sha256).sort().join('\n'));if(hash!==m.schemaHash)fail();
 if(JSON.parse(fs.readFileSync(path.join(root,'release/package.json'),'utf8')).name!=='la-plata-it-monitor')fail();return {root,manifest:m};
}
function noLinks(file){let cursor=path.resolve(file);while(true){if(fs.existsSync(cursor)&&fs.lstatSync(cursor).isSymbolicLink())fail();const parent=path.dirname(cursor);if(parent===cursor)break;cursor=parent;}return file;}
function owned(file,{secret=false,directory=false}={}){noLinks(file);const s=fs.statSync(file);if(s.uid!==0||(s.mode&0o022)||secret&&(s.mode&0o007)||directory&&!s.isDirectory())fail();return s;}
function adminFile(file){const s=owned(file,{secret:true});if(s.mode&0o077)fail();return file;}
function linux(){if(process.platform!=='linux'||typeof process.getuid!=='function'||process.getuid()!==0)fail();}
function command(exe,args,{env,timeout=30000}={}){const r=spawnSync(exe,args,{stdio:'pipe',encoding:'utf8',timeout,env:env||{PATH:'/usr/sbin:/usr/bin:/sbin:/bin',LANG:'C.UTF-8'}});if(r.error||r.status!==0)fail();return r.stdout.trim();}
function assertStopped(){const r=spawnSync('/usr/bin/systemctl',['is-active',UNIT],{encoding:'utf8',timeout:5000});if(r.error||![0,3,4].includes(r.status)||!['inactive','failed','unknown'].includes((r.stdout||'').trim()))fail();}
async function configuration(release){
 const file=PRIVATE+'/service.json';owned(PRIVATE,{directory:true,secret:true});owned(file,{secret:true});
 const module=await import(require('node:url').pathToFileURL(path.join(release,'backend/src/windows-service/environment.js')).href);
 const values=await module.loadServiceEnvironment(file,release);
 if(values.HOST!=='127.0.0.1'||values.PORT!=='9443'||values.PGDATABASE!=='laplata_monitor_pilot'||values.PGUSER!=='lp_monitor_pilot_runtime')fail();
 for(const name of ['backend.env','service.json','server-cert.pem','server-key.pem','isapi-aes.key','backend-ca.pem'])owned(PRIVATE+'/'+name,{secret:true});
 if(fs.readFileSync(PRIVATE+'/isapi-aes.key').length!==32)fail();
 return values;
}
async function paused(release,values){
 const pg=require('node:module').createRequire(path.join(release,'package.json'))('pg');
 const client=new pg.Client({host:values.PGHOST,port:Number(values.PGPORT),database:values.PGDATABASE,user:values.PGUSER,password:values.PGPASSWORD,ssl:values.PGSSL==='true'?{rejectUnauthorized:true,...(values.PGSSL_CA_FILE?{ca:fs.readFileSync(values.PGSSL_CA_FILE)}:{})}:false,connectionTimeoutMillis:5000,query_timeout:5000});
 try{await client.connect();const r=(await client.query('SELECT enabled FROM public.monitoring_control WHERE id=1')).rows;if(r.length!==1||r[0].enabled!==false)fail();if(Number((await client.query('SELECT count(*) n FROM public.device_monitoring WHERE lease_until>now()')).rows[0].n)!==0)fail();}finally{await client.end();}
}
function probe({port=9443,ca,token,serverName='monitor-pilot-backend.internal',endpoint='/api/service/health',timeout=5000}){
 if(!['/api/service/health','/api/monitoring/runtime'].includes(endpoint)||typeof token!=='string'||token.length<32)fail();
 return new Promise((resolve,reject)=>{const req=https.get({hostname:'127.0.0.1',port,servername:serverName,path:endpoint,ca,rejectUnauthorized:true,headers:{Authorization:'Bearer '+token,Accept:'application/json'},timeout},res=>{let body='';res.on('data',c=>{body+=c;if(body.length>65536)req.destroy(Error('limit'));});res.on('end',()=>{try{if(res.statusCode!==200)throw Error('status');resolve(JSON.parse(body));}catch{reject(Error('Health no disponible'));}});});const timer=setTimeout(()=>req.destroy(Error('timeout')),timeout);req.on('error',()=>reject(Error('Health no disponible')));req.on('close',()=>clearTimeout(timer));req.on('timeout',()=>req.destroy());});
}
function atomic(file,value,mode=0o600){const temp=file+'.next';fs.writeFileSync(temp,value,{mode,flag:'wx'});fs.renameSync(temp,file);}
module.exports={ROOT,PRIVATE,ADMIN,UNIT,digest,list,verifyBundle,noLinks,owned,adminFile,linux,command,assertStopped,configuration,paused,probe,atomic,fail};
