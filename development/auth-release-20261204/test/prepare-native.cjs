// Public TLS metadata only in the repository; private fixture files remain ACL-protected.
const fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process'),crypto=require('crypto');
const stage=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-auth-native-')),openssl='C:/Program Files/Git/mingw64/bin/openssl.exe';
function run(exe,args,input){const r=cp.spawnSync(exe,args,{input,encoding:'utf8',windowsHide:true,timeout:15000});if(r.status!==0)throw Error('NATIVE_LAB_PREPARE_FAILED');return r.stdout;}
const sid=run('powershell.exe',['-NoProfile','-Command','[Security.Principal.WindowsIdentity]::GetCurrent().User.Value']).trim();if(!/^S-1-[\d-]+$/.test(sid))throw Error('SID_REQUIRED');run('icacls.exe',[dir,'/inheritance:r','/grant:r','*'+sid+':(OI)(CI)F','*S-1-5-18:(OI)(CI)F']);
run(openssl,['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=LaPlataNativeCandidateLab','-addext','subjectAltName=IP:127.0.0.1','-keyout',path.join(dir,'tls-key.pem'),'-out',path.join(dir,'tls-cert.pem')]);
const cert=new crypto.X509Certificate(fs.readFileSync(path.join(dir,'tls-cert.pem'))),publicFile=path.join(dir,'tls-cert.cer');fs.writeFileSync(publicFile,cert.raw);
const password=crypto.randomBytes(32).toString('hex');
const result=cp.spawnSync(openssl,['pkcs12','-export','-inkey',path.join(dir,'tls-key.pem'),'-in',path.join(dir,'tls-cert.pem'),'-out',path.join(dir,'client.pfx'),'-passout','stdin'],{input:password+'\n',encoding:'utf8',windowsHide:true,timeout:15000});if(result.status!==0)throw Error('LAB_PFX_FAILED');
// Password is passed through stdin only; Import-PfxCertificate keeps the private key non-exportable.
run('powershell.exe',['-NoProfile','-Command',"$c=[Console]::In.ReadToEnd()|ConvertFrom-Json; $p=ConvertTo-SecureString $c.password -AsPlainText -Force; Import-PfxCertificate -FilePath $c.file -CertStoreLocation Cert:\\CurrentUser\\My -Password $p | Out-Null"],JSON.stringify({file:path.join(dir,'client.pfx'),password}));
fs.unlinkSync(path.join(dir,'client.pfx'));
const receipt={directory:dir,certificateSha256:cert.fingerprint256.replaceAll(':','').toLowerCase(),thumbprint:cert.fingerprint.replaceAll(':',''),publicCertificate:publicFile,productionContact:false};
fs.writeFileSync(path.join(stage,'NATIVE-LAB.json'),JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));
