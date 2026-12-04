// The dedicated reader and its revocation remain independent of production login.
export function clientAdmission(clients){
 if(!Array.isArray(clients)||!clients.length||clients.length>128)throw Error('CLIENT_POLICY_REQUIRED');const pins=new Map();
 for(const row of clients){if(!/^[a-f0-9]{64}$/.test(row.sha256||'')||!['viewer','production'].includes(row.mode)||typeof row.revoked!=='boolean'||pins.has(row.sha256))throw Error('INVALID_CLIENT_POLICY');pins.set(row.sha256,{...row});}
 return req=>{if(req.socket.encrypted!==true||req.socket.authorized!==true)return null;const cert=req.socket.getPeerCertificate?.(),row=pins.get(String(cert?.fingerprint256||'').replaceAll(':','').toLowerCase());
  if(!row||row.revoked||!(Date.parse(cert.valid_to)>Date.now()))return null;
  // CORS is not an authorization: Dev must use its own reader identity, even if
  // Windows offers the production certificate to the development WebView.
  if(row.mode==='production'&&req.get?.('Origin')==='http://127.0.0.1:1430')return null;
  return {mode:row.mode};
 };
}
