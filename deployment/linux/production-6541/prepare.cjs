const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../../..');
const proof=JSON.parse(fs.readFileSync(path.join(root,'deployment/linux/production-6516/CHANGES.json'),'utf8'));
const files=['backend/test/monitoring-65.integration.test.js','frontend/js/diagnostics-app.js'];
const sha=file=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex');
const entries=files.map(file=>{const base=proof.files.find(row=>row.file===file);if(!base)throw Error('No existe la base de procedencia aprobada.');return {file,baseSha256:base.sha256,sha256:sha(file)};});
const manifest={stage:'6.5.41',authorization:'HDD_EVENT_MONITORING_2026-11-10',files:entries};
fs.writeFileSync(path.join(__dirname,'SOURCE-CHANGES.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({stage:manifest.stage,trackedFiles:entries.map(x=>x.file)}));
