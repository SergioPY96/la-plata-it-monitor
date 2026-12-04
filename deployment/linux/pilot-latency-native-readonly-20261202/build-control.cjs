// Builds a read-only in-memory audit. Does not execute the observer or deploy files.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../../..'),candidate='deployment/linux/pilot-latency-evidence-20261202';
const files=['decision.cjs','latency-evidence.cjs','observer.cjs','ops.cjs','fixtures.cjs','PLAN.json','decision.test.cjs','observer.test.cjs','runtime.test.cjs','replay.cjs','replay.test.cjs'].map(f=>candidate+'/'+f);
files.push('deployment/linux/five-minute-pilot-0103-20261128/decision.cjs','deployment/linux/five-minute-pilot-0103-20261128/PLAN.json','deployment/linux/pilot-0103-concurrency-20261128/pilot-api.cjs','deployment/linux/pilot-readonly-review-20261202/EVIDENCIA.json','deployment/linux/pilot-latency-diagnosis-20261202/TIMINGS.json');
const modules=Object.fromEntries(files.map(f=>['/virtual/'+f,fs.readFileSync(path.join(root,f),'utf8')]));
const tests=['decision.test.cjs','observer.test.cjs','runtime.test.cjs','replay.test.cjs'].map(f=>'/virtual/'+candidate+'/'+f);
const start=Date.parse('2026-12-01T12:30:00.767Z'),cuts=['2026-12-01T22:47:02.092Z','2026-12-01T22:52:02.177Z','2026-12-01T22:57:02.115Z'];
const newer=require('../pilot-latency-evidence-20261202/ops.cjs'),older=require('../pilot-operational-20261130/ops.cjs');
const queries=cuts.map(c=>({cutoff:c,candidate:newer.query(start,Date.parse(c)),original:older.query(start,Date.parse(c))}));
const data={modules,tests,queries,sourceHashes:Object.fromEntries(files.map(f=>[f,crypto.createHash('sha256').update(modules['/virtual/'+f]).digest('hex')]))};
const encoded=zlib.gzipSync(JSON.stringify(data)).toString('base64');
const py=fs.readFileSync(path.join(__dirname,'audit.py'),'utf8').replace('__PAYLOAD_BASE64__',encoded);
if(Buffer.byteLength(py)>790000)throw Error('audit_payload_limit');
process.stdout.write(JSON.stringify({action:'exec',code:py,output:process.argv[2]||'PILOT-LATENCY-NATIVE-20261202-AUDIT-02.json',timeout:120000}));
