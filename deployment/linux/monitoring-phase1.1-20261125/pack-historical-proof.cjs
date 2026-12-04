const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'../../..'),dir=path.join(process.env.LOCALAPPDATA,'LaPlataMonitorLabs/phase11'),builder=require('../../../backend/scripts/build-linux-lab.cjs');
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex').toUpperCase();
if(hash('artifacts/la-plata-linux-655.zip')!==builder.SOURCE_ZIP||hash('artifacts/la-plata-linux-655/manifest.json')!==builder.SOURCE_MANIFEST)throw Error('Historical proof changed');
require('../lib.cjs').verifyBundle(path.join(root,'artifacts/la-plata-linux-655'));
const files=require('../../../backend/scripts/build-vm-lab.cjs').files(path.join(root,'artifacts/la-plata-linux-655'));
if(files.some(f=>/(?:^|[\\/])\.env|\.(?:pem|key|dpapi|pfx|p12)$/i.test(f)))throw Error('Unexpected historical content');
const r=spawnSync('tar.exe',['-czf',path.join(dir,'historical-proof.tar.gz'),'-C',root,'artifacts/la-plata-linux-655','artifacts/la-plata-linux-655.zip'],{stdio:'ignore',windowsHide:true,timeout:60000});if(r.status!==0)throw Error('Tar failed');console.log('Historical public proof verified');
