import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';
export function createFenceStore(directory,{requireRoot=true}={}){
 if(!path.isAbsolute(directory)||requireRoot&&(process.platform!=='linux'||process.getuid()!==0))throw Error('ROOT_FENCE_REQUIRED');
 const check=(p,secret=false)=>{let f=p;for(;;){const s=fs.lstatSync(f);if(s.isSymbolicLink()||requireRoot&&(s.uid!==0||(s.mode&0o022)))throw Error('FENCE_PATH_UNSAFE');if(f===p&&secret&&(s.mode&0o077))throw Error('FENCE_NOT_PRIVATE');const n=path.dirname(f);if(n===f)break;f=n;}return p;};
 check(directory);const file=directory+'/fence.json',digest=p=>{const fd=fs.openSync(check(p),fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW),h=createHash('sha256'),b=Buffer.alloc(65536);try{let n;while((n=fs.readSync(fd,b,0,b.length,null)))h.update(b.subarray(0,n));return h.digest('hex');}finally{fs.closeSync(fd);}};
 function sync(){const fd=fs.openSync(check(directory),fs.constants.O_RDONLY|fs.constants.O_DIRECTORY|fs.constants.O_NOFOLLOW);try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}}
 function atomic(value){const tmp=file+'.next';if(fs.existsSync(tmp))throw Error('FENCE_PARTIAL_REQUIRES_REVIEW');const fd=fs.openSync(tmp,'wx',0o644);try{fs.writeFileSync(fd,JSON.stringify(value)+'\n');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}fs.renameSync(tmp,file);sync();}
 const privateDir=directory+'/deliveries';if(!fs.existsSync(privateDir))fs.mkdirSync(privateDir,{mode:0o700});check(privateDir,true);
 const delivery=id=>{if(!/^[a-f0-9-]{36}$/.test(id))throw Error('GENERATION_REQUIRED');return privateDir+'/'+id+'.cms';};
 return {read(){if(fs.existsSync(file+'.next'))throw Error('FENCE_PARTIAL_REQUIRES_REVIEW');if(!fs.existsSync(file))return null;check(file);if(fs.statSync(file).size>16384)throw Error('FENCE_SIZE');return JSON.parse(fs.readFileSync(file));},write:atomic,
  writeDelivery(id,bytes){const p=delivery(id),fd=fs.openSync(p,'wx',0o600);try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}const d=fs.openSync(check(privateDir,true),fs.constants.O_RDONLY|fs.constants.O_DIRECTORY);try{fs.fsyncSync(d);}finally{fs.closeSync(d);}sync();},deliveryHash:id=>digest(check(delivery(id),true))};
}

export function readPublicFence(directory){
 let p=directory+'/fence.json';for(;;){const s=fs.lstatSync(p);if(s.uid!==0||s.isSymbolicLink()||(s.mode&0o022))throw Error('FENCE_PATH_UNSAFE');const n=path.dirname(p);if(n===p)break;p=n;}
 if(fs.existsSync(directory+'/fence.json.next'))throw Error('FENCE_PARTIAL_REQUIRES_REVIEW');const file=directory+'/fence.json';if(fs.statSync(file).size>16384)throw Error('FENCE_SIZE');return JSON.parse(fs.readFileSync(file));
}
