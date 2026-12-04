import {spawn} from 'node:child_process';import readline from 'node:readline';import {fileURLToPath} from 'node:url';
export async function createLabPeerPool(database='laplata_auth_dr_lab'){
 if(process.platform!=='linux'||process.getuid()!==0||database!=='laplata_auth_dr_lab')throw Error('LAB_ROOT_REQUIRED');
 const child=spawn('/usr/sbin/runuser',['-u','postgres','--','/usr/bin/node',fileURLToPath(new URL('./peer-worker.mjs',import.meta.url))],{stdio:['pipe','pipe','ignore'],env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'}}),lines=readline.createInterface({input:child.stdout});let pending,dead=false,tail=Promise.resolve();
 const fail=()=>{dead=true;if(pending){clearTimeout(pending.timer);pending.reject(Error('PEER_DATABASE_UNAVAILABLE'));pending=null;}};
 child.on('exit',fail);child.on('error',fail);child.stdin.on('error',fail);
 lines.on('line',line=>{if(!pending||Buffer.byteLength(line)>2097152){child.kill();return;}const p=pending;pending=null;clearTimeout(p.timer);try{const r=JSON.parse(line);if(r.error){const e=Error(r.error);e.code=r.error;p.reject(e);}else p.resolve(r);}catch{p.reject(Error('PEER_PROTOCOL_INVALID'));child.kill();}});
 function request(value){if(dead)return Promise.reject(Error('PEER_DATABASE_UNAVAILABLE'));return new Promise((resolve,reject)=>{if(pending)return reject(Error('PEER_QUERY_OVERLAP'));const timer=setTimeout(()=>{fail();child.kill();},15000);pending={resolve,reject,timer};child.stdin.write(JSON.stringify(value)+'\n');});}
 const first=await request({database});if(!first.ready)throw Error('PEER_NOT_READY');
 const pool={async connect(){let release;const mine=new Promise(r=>release=r),old=tail;tail=tail.then(()=>mine);await old;let done=false;return {query:requestQuery,release(){if(!done){done=true;release();}}};},async query(sql,values){const c=await pool.connect();try{return await c.query(sql,values);}finally{c.release();}},async end(){await tail;child.stdin.end();await new Promise(r=>child.exitCode!==null?r():child.once('exit',r));}};
 const requestQuery=(sql,values=[])=>request({sql,values});return pool;
}
