const fs=require('node:fs'),path=require('node:path'),https=require('node:https'),tls=require('node:tls'),assert=require('node:assert/strict');
const ca=fs.readFileSync(path.join(__dirname,'evidence/backend-ca.pem')),out=process.argv[2]||'windows-https.json',cases=[];
function request(route,{method='GET',badCA=false,badName=false}={}){return new Promise((resolve,reject)=>{const req=https.request({hostname:'10.0.111.140',agent:false,port:9443,servername:'',path:route,method,ca:badCA?[]:ca,rejectUnauthorized:true,minVersion:'TLSv1.2',checkServerIdentity:(host,cert)=>tls.checkServerIdentity(badName?'invalid-monitor.internal':host,cert),headers:{Accept:'application/json',...(method==='POST'?{'Content-Type':'application/json'}:{})},timeout:10000},res=>{let body='';res.on('data',b=>{body+=b;if(body.length>1000000)req.destroy(Error('response_limit'));});res.on('end',()=>{try{resolve({status:res.statusCode,authorized:req.socket.authorized,tls:req.socket.getProtocol(),data:JSON.parse(body)});}catch(e){reject(e);}});});req.on('error',reject);req.on('timeout',()=>req.destroy(Error('timeout')));if(method==='POST')req.write('{}');req.end();});}
(async()=>{
 const dashboard=await request('/api/dashboard');assert.equal(dashboard.status,200);assert.equal(dashboard.authorized,true);cases.push('dashboard_HTTPS_chain_SAN_expiry_verified');
 const devices=await request('/api/devices');assert.equal(devices.status,200);cases.push('devices_read_only_from_Windows');
 await assert.rejects(()=>request('/api/dashboard',{badCA:true}));cases.push('untrusted_CA_rejected');
 await assert.rejects(()=>request('/api/dashboard',{badName:true}));cases.push('wrong_server_identity_rejected');
 const denied=await request('/api/devices',{method:'POST'});assert.ok([401,403].includes(denied.status));cases.push('unauthenticated_write_rejected');
 const result={at:new Date().toISOString(),passed:cases.length,cases,tls:dashboard.tls,authorized:dashboard.authorized,dashboard:dashboard.data,devices:devices.data};
 fs.writeFileSync(path.join(__dirname,'evidence',out),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({passed:cases.length,cases,tls:dashboard.tls,authorized:dashboard.authorized}));
})().catch(e=>{console.error(e.stack||e.message);process.exitCode=1;});
