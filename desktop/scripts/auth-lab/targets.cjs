// Real SQL/controller protocol with a TEST-NET-only, in-memory network fixture.
// Never executes nft, ip, a TLS probe, or a shell command.
const path=require('node:path'),root=path.resolve(__dirname,'../../..');
const fixture=require(root+'/backend/test/fixtures/target-control.cjs'),P=require(root+'/development/persistent-auth-stage3-20261202/backend/target-policy.cjs'),C=require(root+'/development/persistent-auth-stage3-20261202/backend/target-controller.cjs');
module.exports.create=async({ownerPool,controlPool,dir,issuerHash})=>{
 // Only these three fixtures are preapproved; user-editable inventory fields
 // never cause new targets to become authorized after a restart.
 for(const b of (await ownerPool.query('SELECT id,number FROM branches WHERE number IN(1,3,8)')).rows)await ownerPool.query("INSERT INTO device_target_permissions(id,branch_id,ip_address,port,protocol,protection,ca_selector,desired_enabled,applied_enabled,applied_revision) VALUES($1,$2,$3,443,'https','https','system',true,true,1) ON CONFLICT(ip_address,port,protocol) DO NOTHING",[require('node:crypto').randomUUID(),b.id,'192.0.2.'+b.number]);
 const c=fixture.authority(),network=fixture.fakeNft();let snapshot={records:[]},pending=Promise.resolve();
 async function apply(){const rows=(await ownerPool.query('SELECT b.number AS branch_number,host(p.ip_address) AS ip_address,p.port,p.protocol FROM device_target_permissions p JOIN branches b ON b.id=p.branch_id')).rows;if(rows.some(r=>!/^192\.0\.2\.\d+$/.test(r.ip_address)))throw Error('LAB_SCOPE_ONLY');c.managedInventory.targetControl.exceptions=rows;
  const client=await controlPool.connect();try{await C.synchronize(c,{client,allowTestExecution:true,expectedDatabase:'laplata_auth_modules',expectedRole:'authfull_controller',issuerHash,nft:network.run,fileSystem:fixture.writableFs,statePath:path.join(dir,'fixture-targets.json'),routeCheck:async t=>{if(!/^192\.0\.2\.\d+$/.test(t.ip_address))throw Error('scope_violation');},tlsProbe:async t=>{if(!/^192\.0\.2\.\d+$/.test(t.ip_address))throw Error('tls_untrusted');}});snapshot=JSON.parse(require('node:fs').readFileSync(path.join(dir,'fixture-targets.json')));}finally{client.release();}}
 const sync=()=>{const next=pending.then(apply);pending=next.catch(()=>{});return next;};await sync();
 return {sync,done:()=>pending,registered:()=>snapshot.records.flatMap(r=>r.device_ids.map(id=>({...P.entry(c,r),device_id:String(id)}))),discovery:()=>snapshot.records.map(r=>P.entry(c,r)),permission:async(client,target)=>{if(!/^192\.0\.2\.\d+$/.test(target.ip))throw Error('LAB_SCOPE_ONLY');return P.assertDatabaseTarget(client,target,c,{reader:()=>snapshot,route:()=>true});}};
};
