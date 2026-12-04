const fs=require('fs'),path=require('path'),cp=require('child_process'),crypto=require('crypto');const stage=path.resolve(__dirname,'..'),file=path.join(stage,'NATIVE-LAB.json'),cfg=JSON.parse(fs.readFileSync(file)),dir=cfg.directory,openssl='C:/Program Files/Git/mingw64/bin/openssl.exe';
if(path.dirname(dir)!==path.resolve(require('os').tmpdir())||!path.basename(dir).startsWith('laplata-auth-native-'))throw Error('LAB_SCOPE');
const cert=new crypto.X509Certificate(fs.readFileSync(path.join(dir,'tls-cert.pem')));if(cert.fingerprint256.replaceAll(':','').toLowerCase()!==cfg.certificateSha256)throw Error('ROOT_MISMATCH');
function run(exe,args,input){const r=cp.spawnSync(exe,args,{input,encoding:'utf8',windowsHide:true,timeout:15000});if(r.status!==0)throw Error('LEAF_LAB_FAILED');return r.stdout;}
for(const name of ['server','client']){
 run(openssl,['req','-new','-newkey','rsa:2048','-nodes','-subj','/CN=LaPlataNativeLab-'+name,'-keyout',path.join(dir,name+'-key.pem'),'-out',path.join(dir,name+'.csr')]);
 fs.writeFileSync(path.join(dir,name+'.ext'),'basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage='+ (name==='server'?'serverAuth\nsubjectAltName=IP:127.0.0.1,DNS:monitor-pilot-backend.internal\n':'clientAuth\n'));
 run(openssl,['x509','-req','-in',path.join(dir,name+'.csr'),'-CA',path.join(dir,'tls-cert.pem'),'-CAkey',path.join(dir,'tls-key.pem'),'-set_serial','0x'+crypto.randomBytes(16).toString('hex'),'-days','1','-extfile',path.join(dir,name+'.ext'),'-out',path.join(dir,name+'-cert.pem')]);
}
const client=new crypto.X509Certificate(fs.readFileSync(path.join(dir,'client-cert.pem'))),password=crypto.randomBytes(32).toString('hex');
run(openssl,['pkcs12','-export','-inkey',path.join(dir,'client-key.pem'),'-in',path.join(dir,'client-cert.pem'),'-certfile',path.join(dir,'tls-cert.pem'),'-out',path.join(dir,'client.pfx'),'-passout','stdin'],password+'\n');
run('powershell.exe',['-NoProfile','-Command',"$c=[Console]::In.ReadToEnd()|ConvertFrom-Json; $p=ConvertTo-SecureString $c.password -AsPlainText -Force; Import-PfxCertificate -FilePath $c.file -CertStoreLocation Cert:\\CurrentUser\\My -Password $p | Out-Null"],JSON.stringify({file:path.join(dir,'client.pfx'),password}));fs.unlinkSync(path.join(dir,'client.pfx'));
// Remove only the former fixture CA private identity from MY. Public ROOT trust is separate.
run('powershell.exe',['-NoProfile','-Command',"Remove-Item -LiteralPath 'Cert:\\CurrentUser\\My\\"+cfg.thumbprint+"' -DeleteKey"]);
cfg.clientCertificateSha256=client.fingerprint256.replaceAll(':','').toLowerCase();cfg.clientThumbprint=client.fingerprint.replaceAll(':','');fs.writeFileSync(file,JSON.stringify(cfg,null,2)+'\n');console.log(JSON.stringify({rootSha256:cfg.certificateSha256,clientSha256:cfg.clientCertificateSha256,privateIdentity:'CurrentUser MY, non-exportable'}));
