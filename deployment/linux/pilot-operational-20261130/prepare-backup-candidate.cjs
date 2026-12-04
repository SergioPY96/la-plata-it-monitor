// Local proposal only. Never patches the installed protected tooling.
const fs=require('fs'),crypto=require('crypto'),path=require('path');
const p=__dirname;
const s=JSON.parse(JSON.parse(fs.readFileSync(path.join(p,'BACKUP-DIAGNOSIS.json'))).stdout).backupSources['bounded-backup.cjs'];
const old="encrypt:['/usr/bin/openssl','cms','-encrypt','-binary'",next="encrypt:['/usr/bin/openssl','cms','-encrypt','-stream','-binary'";
if(s.split(old).length!==2)throw Error('unexpected_source');
const fixed=s.replace(old,next);
fs.writeFileSync(path.join(p,'BACKUP-STREAM-CANDIDATE.patch'),'LOCAL ONLY - NOT APPLIED OR ATTESTED\n--- installed/bounded-backup.cjs\n+++ proposed/bounded-backup.cjs\n@@\n-'+s.split('\n').find(l=>l.includes(old))+'\n+'+fixed.split('\n').find(l=>l.includes(next))+'\n');
fs.writeFileSync(path.join(p,'BACKUP-STREAM-CANDIDATE.json'),JSON.stringify({applied:false,productionReady:false,originalSourceSha256:crypto.createHash('sha256').update(s).digest('hex'),candidateSourceSha256:crypto.createHash('sha256').update(fixed).digest('hex'),change:'CMS encryption -stream; preserve AES256, budgets, recipient, hashing, permissions and lock',requires:['full real encrypted backup restoration','protected tooling manifest and attestation transition','fresh package and native protected update regression']},null,2)+'\n');
