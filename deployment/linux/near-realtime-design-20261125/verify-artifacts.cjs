const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const dir=__dirname,root=path.resolve(dir,'../../..'),hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const ctx=JSON.parse(fs.readFileSync(path.join(dir,'CONTEXTO.json'))),verified=[];
for(const [name,expected] of Object.entries(ctx.source_hashes)){const file=name==='backend/src/monitoring/service.js'?path.join(dir,'../monitoring-frequency-audit-20261125/collected-code',name):path.join(root,name);const actual=hash(file);assert.equal(actual,expected,name);verified.push({file:path.relative(root,file),sha256:actual});}
const exe='artifacts/LaPlataITMonitor-visual-20261124-r4.exe',exeHash=hash(path.join(root,exe));assert.equal(exeHash,'22cfcbb4835f0dbd235bfd2eaf4f582984c7b0eb95e317f0644a3e19ea65e8d3');
fs.writeFileSync(path.join(dir,'PRESERVACION.json'),JSON.stringify({verification:'Read-only local hashes; this is not a filesystem-wide snapshot. No Git metadata was present in this working copy.',productionClient:{file:exe,sha256:exeHash},sourceComparison:verified},null,2));
const files=fs.readdirSync(dir).filter(n=>n!=='SHA256SUMS.txt'&&fs.statSync(path.join(dir,n)).isFile()).sort();fs.writeFileSync(path.join(dir,'SHA256SUMS.txt'),files.map(n=>hash(path.join(dir,n))+'  '+n).join('\n')+'\n');
console.log(JSON.stringify({verifiedSources:verified.length,productionExeUnchanged:true,hashedArtifacts:files.length}));
