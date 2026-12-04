const https=require('node:https');
// Deployment deliberately crosses a backend restart. Never reuse an old pooled socket.
function requestJson(options,path){
 return new Promise((resolve,reject)=>{
  const req=https.get({...options,path,agent:false,rejectUnauthorized:true,minVersion:'TLSv1.2',timeout:10000},res=>{
   let body='';res.on('data',data=>{body+=data;if(body.length>2000000)req.destroy(Error('response_limit'));});
   res.on('end',()=>{if(res.statusCode!==200)return reject(Error('api_http_'+res.statusCode));try{resolve(JSON.parse(body));}catch{reject(Error('api_json'));}});
   res.on('error',()=>reject(Error('api_response_interrupted')));
  });
  req.on('error',error=>reject(Object.assign(Error('api_transport'),{transportCode:['ECONNRESET','ECONNREFUSED','ETIMEDOUT','CERT_HAS_EXPIRED','ERR_TLS_CERT_ALTNAME_INVALID','SELF_SIGNED_CERT_IN_CHAIN','DEPTH_ZERO_SELF_SIGNED_CERT'].includes(error.code)?error.code:'OTHER'})));
  req.on('timeout',()=>req.destroy(Error('timeout')));
 });
}
module.exports={requestJson};
