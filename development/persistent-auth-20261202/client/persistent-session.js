// REFERENCE HOST MODEL FOR TESTS ONLY. Never import this into a WebView renderer.
// The lab Node host owns the protocol and invokes the real isolated DPAPI adapter.
// A future Tauri implementation must keep this flow inside native code/IPC.
// Production/Dev do not import this staged module yet.
export function createPersistentSession({vault,request,server,clientId,allowAdministration=false}){
 const u=new URL(server);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||!['','/'].includes(u.pathname))throw Error('HTTPS_SERVER_REQUIRED');
 let access=null,until=0,busy=null;
 const body=b=>({...b,client_id:clientId});
 const clearAccess=()=>{access=null;until=0;};
 const validate=r=>{if(!/^lpaccess_[A-Za-z0-9_-]{43}$/.test(r.access_token)||!/^lprefresh_[A-Za-z0-9_-]{43}$/.test(r.refresh_token)||r.server_id!==server||!Number.isFinite(Date.parse(r.expires_at)))throw Error('INVALID_SESSION');};
 const accept=r=>{validate(r);if(Date.parse(r.expires_at)<=Date.now())throw Error('EXPIRED_SESSION');access=r.access_token;until=Date.parse(r.expires_at);};
 const requireAdmin=()=>{if(!allowAdministration)throw Error('DEVELOPMENT_READ_ONLY');};
 async function pendingLogout(saved){try{await request('/logout',body({refresh_token:saved.refresh_token}));}catch(e){if(!['REFRESH_REJECTED','REFRESH_REUSE'].includes(e.message))throw e;}await vault.clear();}
 async function renew(recoveryRetries=1){
  requireAdmin();clearAccess();let s=await vault.read();if(!s)return {authenticated:false};
  if(s.server!==server||s.clientId!==clientId)throw Error('SERVER_BINDING_MISMATCH');
  if(s.logout){await pendingLogout(s);return {authenticated:false};}
  if(s.ack){await request('/ack',body({refresh_token:s.refresh_token,operation_id:s.ack}));s={...s,ack:null};await vault.write(s);}
  const operation_id=s.pending||crypto.randomUUID();s={...s,pending:operation_id};await vault.write(s);
  const r=await request('/refresh',body({refresh_token:s.refresh_token,operation_id}));
  validate(r);if(r.operation_id!==operation_id)throw Error('INVALID_ROTATION');
  // Durable DPAPI write BEFORE acknowledgement. A lost response reuses the persisted ID.
  const next={server,clientId,refresh_token:r.refresh_token,pending:null,ack:operation_id,logout:false};
  await vault.write(next);await request('/ack',body({refresh_token:r.refresh_token,operation_id}));await vault.write({...next,ack:null});
  if(Date.parse(r.expires_at)<=Date.now()+30000){if(recoveryRetries<=0)throw Error('EXPIRED_SESSION');return renew(recoveryRetries-1);}
  accept(r);return {authenticated:true};
 }
 async function serial(fn){if(busy)throw Error('AUTHORIZATION_BUSY');busy=fn();try{return await busy;}finally{busy=null;}}
 return {
  login(username,password){return serial(async()=>{requireAdmin();clearAccess();const old=await vault.read();if(old?.logout)await pendingLogout(old);const r=await request('/login',body({username,password}));validate(r);await vault.write({server,clientId,refresh_token:r.refresh_token,pending:null,ack:null,logout:false});accept(r);return {authenticated:true};});},
  restore:()=>serial(renew),
  async authorize(){requireAdmin();if(busy)await busy;if(!access||Date.now()>=until-30000)await serial(renew);if(!access)throw Error('ADMIN_REQUIRED');try{await request('/access',null,access,'GET');return access;}catch(e){clearAccess();throw e;}},
  logout(){return serial(async()=>{clearAccess();const saved=await vault.read();if(!saved)return {revoked:true};await vault.write({...saved,logout:true});try{await pendingLogout(saved);return {revoked:true};}catch{return {revoked:false,local_blocked:true,revocation_pending:true};}});},
  disconnected:clearAccess,
  status:()=>({authenticated:!!access&&Date.now()<until}),
 };
}
