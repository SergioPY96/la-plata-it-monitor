import fs from 'node:fs';import {X509Certificate,createHash} from 'node:crypto';import {spawnSync} from 'node:child_process';
const oid={server:'1.3.6.1.5.5.7.3.1',client:'1.3.6.1.5.5.7.3.2',recovery:'1.3.6.1.5.5.7.3.4'};
export function verifyPki({certificate,root,intermediate,crls,rootSha256,role,allowedIPs=['10.0.111.140'],minimumDays=30}){
 if(process.platform!=='linux'||!oid[role]||!Number.isSafeInteger(minimumDays)||minimumDays<0||!Array.isArray(allowedIPs)||!allowedIPs.length)throw Error('EXPLICIT_PKI_POLICY_REQUIRED');
 const paths=[certificate,root,intermediate,crls];for(const p of paths){if(typeof p!=='string'||!p.startsWith('/'))throw Error('PKI_PUBLIC_FILE_REQUIRED');const s=fs.lstatSync(p);if(!s.isFile()||s.isSymbolicLink()||s.size>131072)throw Error('PKI_PUBLIC_FILE_REQUIRED');}
 const cert=new X509Certificate(fs.readFileSync(certificate)),ca=new X509Certificate(fs.readFileSync(root)),issuer=new X509Certificate(fs.readFileSync(intermediate)),hash=b=>createHash('sha256').update(b).digest('hex');
 if(!/^[a-f0-9]{64}$/.test(rootSha256||'')||hash(ca.raw)!==rootSha256||!ca.ca||!issuer.ca||!issuer.checkIssued(ca)||cert.ca||!cert.checkIssued(issuer))throw Error('PKI_CHAIN_POLICY_REJECTED');
 if(Date.parse(cert.validFrom)>Date.now()||Date.parse(cert.validTo)-Date.now()<minimumDays*86400000)throw Error('PKI_RENEWAL_REQUIRED');
 if(cert.publicKey.asymmetricKeyType!=='rsa'||cert.publicKey.asymmetricKeyDetails.modulusLength<3072||!cert.keyUsage?.includes(oid[role])||cert.keyUsage.some(x=>x!==oid[role]))throw Error('PKI_PURPOSE_REJECTED');
 if(role==='server'){const sans=(cert.subjectAltName||'').split(', ').map(s=>s.replace(/^IP Address:/,''));if(sans.length!==allowedIPs.length||sans.some(s=>!allowedIPs.includes(s))||allowedIPs.some(ip=>!cert.checkIP(ip)))throw Error('PKI_IP_IDENTITY_REJECTED');}
 const purpose=role==='server'?'sslserver':role==='client'?'sslclient':'smimeencrypt';
 const args=['verify','-x509_strict','-purpose',purpose,'-CAfile',root,'-untrusted',intermediate,'-CRLfile',crls,'-crl_check_all',...(role==='server'?['-verify_ip',allowedIPs[0]]:[]),certificate];
 const r=spawnSync('/usr/bin/openssl',args,{encoding:'utf8',timeout:10000,maxBuffer:131072});if(r.status!==0)throw Error('PKI_TRUST_OR_REVOCATION_REJECTED');
 return {verified:true,role,sha256:hash(cert.raw),rootSha256,expiresAt:new Date(cert.validTo).toISOString(),revocationChecked:true,minimumDays};
}
