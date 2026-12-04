const installed=new WeakMap();
export function observeDatabase(pool,{onEvent=()=>{},maxWaiting=32}={}){
  if(installed.has(pool))return installed.get(pool);
  let pending=0,acquired=0,released=0,rejected=0,errors=0,queryErrors=0;const waits=[],clients=new WeakSet();
  const emit=(event,extra={})=>{try{onEvent({event,...extra});}catch{}};
  const connect=pool.connect.bind(pool);
  const instrument=client=>{
    if(!client||clients.has(client))return;clients.add(client);
    if(typeof client.query!=='function')return;
    const query=client.query.bind(client),failure=error=>{queryErrors++;emit('database_query_failed',{reason:error?.code==='57014'?'statement_timeout':['53300','53400'].includes(error?.code)?'connection_limit':'database_unavailable'});};
    client.query=(...args)=>{
      const last=args.at(-1);if(typeof last==='function')args[args.length-1]=(error,...rest)=>{if(error)failure(error);last(error,...rest);};
      try{const result=query(...args);return typeof last!=='function'&&result?.catch?result.catch(error=>{failure(error);throw error;}):result;}catch(error){failure(error);throw error;}
    };
  };
  const record=(started,error)=>{const ms=Math.max(0,performance.now()-started);waits.push(ms);if(waits.length>128)waits.shift();if(error){errors++;emit('database_acquire_failed',{reason:['53300','53400'].includes(error.code)?'connection_limit':error.code==='57014'?'statement_timeout':'database_unavailable',wait_ms:Math.round(ms)});}else acquired++;};
  pool.connect=function(callback){
    const started=performance.now();
    if(pending>=maxWaiting){rejected++;const error=Object.assign(new Error('Database acquisition queue full'),{code:'DB_QUEUE_FULL'});emit('database_acquire_rejected',{reason:'queue_limit'});if(callback){queueMicrotask(()=>callback(error));return;}return Promise.reject(error);}
    pending++;
    if(callback){try{return connect((error,client,release)=>{pending--;record(started,error);if(!error)instrument(client);let done=false;const observedRelease=release&&((broken)=>{if(!done){done=true;released++;return release(broken);}});if(!error&&client&&observedRelease)client.release=observedRelease;callback(error,client,observedRelease);});}catch(error){pending--;record(started,error);throw error;}}
    return connect().then(client=>{pending--;record(started);instrument(client);const release=client.release.bind(client);let done=false;client.release=broken=>{if(!done){done=true;released++;return release(broken);}};return client;},error=>{pending--;record(started,error);throw error;});
  };
  pool.on?.('error',()=>{errors++;emit('database_idle_error',{reason:'database_unavailable'});});
  const metrics=()=>{const sorted=[...waits].sort((a,b)=>a-b);return {pending,acquired,released,rejected,errors,query_errors:queryErrors,pool_total:pool.totalCount??null,pool_idle:pool.idleCount??null,pool_waiting:pool.waitingCount??null,acquire_wait_p95_ms:sorted.length?sorted[Math.ceil(sorted.length*.95)-1]:null};};
  installed.set(pool,metrics);return metrics;
}
export async function withTransaction(database,work,{begin='BEGIN ISOLATION LEVEL READ COMMITTED'}={}){
  const client=await database.connect();let broken;
  const lost=error=>{broken=error||Error('Database unavailable');};client.on?.('error',lost);
  try{await client.query(begin);const value=await work(client);await client.query('COMMIT');return value;}
  catch(error){try{await client.query('ROLLBACK');}catch{broken=Error('Database rollback unavailable');}throw error;}
  finally{client.removeListener?.('error',lost);client.release(broken);}
}
