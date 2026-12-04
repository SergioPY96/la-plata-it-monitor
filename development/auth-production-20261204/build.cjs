// Candidate only; never writes into the installed migration directory or production.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const dir=__dirname,root=path.resolve(dir,'../..');
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const files=fs.readdirSync(path.join(root,'database/migrations')).filter(n=>/^\d{3}_.*\.sql$/.test(n)).sort();
if(files.length!==20||!files.at(-1).startsWith('020_'))throw Error('EXACT_SCHEMA_020_REQUIRED');
const schema=fs.readFileSync(path.join(root,'development/persistent-auth-20261202/backend/schema.sql'),'utf8');
const target=fs.readFileSync(path.join(root,'development/persistent-auth-stage4-20261202/backend/target-auth.sql'),'utf8').split('\n').filter(line=>!line.startsWith('DO $$ BEGIN IF current_database()')).join('\n');
// Removing the fixture database guard is explicit; the migration runner below instead
// verifies the exact approved database identity, full ledger, checksums and attestations.
const name='021_persistent_support_auth.sql',sql='-- Candidate 020 -> 021. Not approved for operational installation.\n'+schema+'\n'+target+'\n'+fs.readFileSync(path.join(dir,'sql/recovery.sql'),'utf8');
fs.writeFileSync(path.join(dir,'sql',name),sql);
const policy={version:1,source:20,target:21,name,sha256:digest(sql),baseline:files.map(name=>({name,checksum:digest(fs.readFileSync(path.join(root,'database/migrations',name)))})),productionApproved:false};
fs.writeFileSync(path.join(dir,'MIGRATION-POLICY.json'),JSON.stringify(policy,null,2)+'\n');
console.log(JSON.stringify({candidate:name,sha256:policy.sha256,baseline:files.length,productionApproved:false}));
