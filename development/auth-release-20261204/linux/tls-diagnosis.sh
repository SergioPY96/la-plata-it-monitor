set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo grep -n 'tls_invalid\|verifyTls\|validTo\|checkHost\|checkIP\|subjectAltName' /opt/la-plata-it-monitor-pilot/tools/production-6518/profile/{guard,storage,initial-check}.cjs
sudo node <<'JS'
const fs=require('fs'),crypto=require('crypto'),p='/etc/la-plata-it-monitor-pilot/private/',s=new crypto.X509Certificate(fs.readFileSync(p+'server-cert.pem')),ca=new crypto.X509Certificate(fs.readFileSync(p+'backend-ca.pem')),c=JSON.parse(fs.readFileSync(p+'pilot.json'));console.log(JSON.stringify({san:s.subjectAltName,validFrom:s.validFrom,validTo:s.validTo,ca:ca.ca,issuerVerified:s.verify(ca.publicKey),ip:s.checkIP('127.0.0.1'),dns:s.checkHost('monitor-pilot-backend.internal'),keyMatches:crypto.createPublicKey(fs.readFileSync(p+'server-key.pem')).export({type:'spki',format:'der'}).equals(s.publicKey.export({type:'spki',format:'der'})),clientAccess:!!c.clientAccess,configuredBind:c.clientAccess?.bindAddress}));
JS
