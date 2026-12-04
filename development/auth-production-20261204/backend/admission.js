// TLS must request and validate client certificates before Express receives a request.
// Certificate pins are public metadata, not grants of administrative permissions.
export function clientAdmission(clients) {
 if(!Array.isArray(clients)||!clients.length||clients.length>128)throw Error('CLIENT_POLICY_REQUIRED');
 const pins=new Map();
 for(const row of clients){if(!/^[a-f0-9]{64}$/.test(row.sha256||'')||!['viewer','production'].includes(row.mode)||typeof row.revoked!=='boolean'||pins.has(row.sha256))throw Error('INVALID_CLIENT_POLICY');pins.set(row.sha256,{...row});}
 return req=>{if(req.socket.encrypted!==true||req.socket.authorized!==true)return null;
  const cert=req.socket.getPeerCertificate?.();
  const row=pins.get(String(cert?.fingerprint256||'').replaceAll(':','').toLowerCase());
  return row&&!row.revoked&&Date.parse(cert.valid_to)>Date.now()?{mode:row.mode}:null;
 };
}
