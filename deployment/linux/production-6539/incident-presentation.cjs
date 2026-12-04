const fs=require('fs'),p=require('path'),stage='deployment/linux/production-6539';let f='frontend/js/incidents-app.js';const out=p.join(stage,'baseline',f);fs.mkdirSync(p.dirname(out),{recursive:true});fs.copyFileSync(f,out);let s=fs.readFileSync(f,'utf8');s="import {clockIncidentDescription} from './clock-presentation.js';\n"+s;s=s.replace('description.textContent=incident.description||incident.title;', 'description.textContent=clockIncidentDescription(incident);').replace("['Descripci\u00f3n',selected.description||selected.title]", "['Descripci\u00f3n',clockIncidentDescription(selected)]");fs.writeFileSync(f,s);
f='frontend/js/clock-presentation.js';s=fs.readFileSync(f,'utf8');s+=`
// Render known stored clock observations without rewriting incident history.
export function clockIncidentDescription(incident){
 const original=incident.description||incident.title;
 if(incident.problem_type!=='clock'||typeof original!=='string')return original;
 const m=/^(.*?)Hora DVR: ([^;]+); hora servidor: ([^;]+); diferencia DVR [\\u2212-] servidor: (-?\\d+(?:\\.\\d+)?) s; comprobaci\\u00f3n: (\\S+)\\.$/.exec(original);
 if(!m)return original;
 const difference=Number(m[4]),a=Date.parse(m[2]),b=Date.parse(m[3]);
 if(!Number.isFinite(a)||!Number.isFinite(b)||Math.abs((a-b)/1000-difference)>0.001)return original;
 return m[1]+'Hora DVR: '+formatRecordingDate(m[2])+' (Paraguay); hora servidor: '+formatRecordingDate(m[3])+' (Paraguay); diferencia DVR \u2212 servidor: '+clockDifference(difference)+'; comprobaci\u00f3n: '+formatRecordingDate(m[5])+'.';
}
`;fs.writeFileSync(f,s);
f='desktop/test/clock.test.js';s=fs.readFileSync(f,'utf8').replace('markClockStale,clockDifference}', 'markClockStale,clockDifference,clockIncidentDescription}');s+=`
test('stored clock incident descriptions use comparable Paraguay times and readable duration without rewriting unrelated incidents',()=>{
 const description='Hora DVR: 2026-11-10T13:46:55.000Z; hora servidor: 2026-11-10T12:16:56.428Z; diferencia DVR \u2212 servidor: 5398.572 s; comprobaci\u00f3n: 2026-11-10T12:16:56.500Z.';
 const incident={problem_type:'clock',description};const text=clockIncidentDescription(incident);assert.match(text,/10\\/11\\/2026 10:46:55/);assert.match(text,/10\\/11\\/2026 09:16:56/);assert.match(text,/1 h 30 min/);assert.doesNotMatch(text,/5398|T13:46/);assert.equal(incident.description,description);
 assert.equal(clockIncidentDescription({...incident,problem_type:'manual'}),description);assert.equal(clockIncidentDescription({...incident,description:'Registro no interpretable'}),'Registro no interpretable');assert.equal(clockIncidentDescription({...incident,description:description.replace('5398.572','8000')}),description.replace('5398.572','8000'));
});
`;fs.writeFileSync(f,s);
// Extend the current source record while leaving previous delivery manifests intact.
f=p.join(stage,'SOURCE-CHANGES.json');const proof=JSON.parse(fs.readFileSync(f));const base=JSON.parse(fs.readFileSync('deployment/linux/production-6516/CHANGES.json')).files,crypto=require('crypto'),hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');for(const file of ['frontend/js/incidents-app.js','frontend/js/clock-presentation.js','desktop/test/clock.test.js']){let entry=proof.files.find(e=>e.file===file);if(!entry){entry={file,baseSha256:base.find(e=>e.file===file)?.sha256||null,previousSha256:hash(p.join(stage,'baseline',file))};proof.files.push(entry);}entry.sha256=hash(file);}fs.writeFileSync(f,JSON.stringify(proof,null,2));
