const fs=require('node:fs'),path=require('node:path');
// Single-process store. Caller must hold the exclusive observer lock across step.
function atomicStore(directory,{requireRoot=process.platform==='linux'}={}){
 const dir=path.resolve(directory);const check=p=>{const s=fs.lstatSync(p);if(s.isSymbolicLink()||requireRoot&&(s.uid!==0||(s.mode&0o022)))throw Error('unprotected_observer_path');return s;};
 for(let p=dir;;p=path.dirname(p)){check(p);if(p===path.dirname(p))break;}
 const state=path.join(dir,'STATE.json'),log=path.join(dir,'metrics.jsonl');
 function write(value){if(fs.existsSync(state))check(state);const tmp=path.join(dir,'STATE.next');if(fs.existsSync(tmp)){const s=check(tmp);if(!s.isFile()||s.size>65536)throw Error('invalid_incomplete_state');fs.unlinkSync(tmp);}const data=JSON.stringify(value)+'\n';if(Buffer.byteLength(data)>65536)throw Error('state_size_limit');const fd=fs.openSync(tmp,fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_WRONLY|(fs.constants.O_NOFOLLOW||0),0o600);try{fs.writeFileSync(fd,data);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}fs.renameSync(tmp,state);if(process.platform==='linux'){const d=fs.openSync(dir,'r');try{fs.fsyncSync(d);}finally{fs.closeSync(d);}}}
 return {async read(){check(state);if(fs.statSync(state).size>65536)throw Error('state_size_limit');return JSON.parse(fs.readFileSync(state,'utf8'));},write,
 async append(value){const bytes=Buffer.from(JSON.stringify(value)+'\n');if(bytes.length>8192)throw Error('sample_size_limit');if(fs.existsSync(log)){check(log);if(fs.statSync(log).size+bytes.length>16777216)throw Error('observation_log_limit');}const fd=fs.openSync(log,fs.constants.O_CREAT|fs.constants.O_APPEND|fs.constants.O_WRONLY|(fs.constants.O_NOFOLLOW||0),0o600);try{fs.writeSync(fd,bytes);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}}};
}
module.exports={atomicStore};
