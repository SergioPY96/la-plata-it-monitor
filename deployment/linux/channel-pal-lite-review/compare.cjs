const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
(async()=>{
const root=path.resolve(__dirname,'../../..'),source=path.join(root,'deployment/linux/channel-metadata-audit/20261119/EVIDENCIA.json');
const evidence=JSON.parse(fs.readFileSync(source)),{legacyChannels}=await import('../../../backend/src/adapters/recorders/hikvision/parse.js');
const before={},after={},comparison=[],cohort=[];
for(const row of evidence.rows){
 const items=row.channels.map(c=>({id:c.number,resDesc:c.legacy_metadata.res_desc,videoInputEnabled:c.legacy_metadata.enabled_reported,videoFormat:c.legacy_metadata.video_format,inputPort:c.legacy_metadata.input_port}));
 const parsed=legacyChannels({VideoInputChannelList:{VideoInputChannel:items}});
 for(const channel of row.channels){const c=parsed.find(x=>x.number===channel.number);before[channel.state]=(before[channel.state]||0)+1;after[c.state]=(after[c.state]||0)+1;
 const entry={branch:row.branch,model:row.model,firmware:row.firmware,number:channel.number,resDesc:channel.legacy_metadata.res_desc,enabled:channel.legacy_metadata.video_input_enabled,before:channel.state,after:c.state,reason:c.legacy_metadata.reason,incident:channel.active_incident_id||null,independentSignalEvidence:channel.state!=='unverified'};comparison.push(entry);
 if(channel.state==='unverified'&&channel.legacy_metadata.res_desc!=='PAL')cohort.push({...entry,independentSignalEvidence:false,corroboration:'not_available_in_saved_payload'});
 }
}
const manifest=JSON.parse(fs.readFileSync(path.join(root,'deployment/linux/channel-metadata-review/FILES.json'))),sources=manifest.files.filter(f=>f.file.startsWith('backend/src/')||f.file.startsWith('frontend/')).map(f=>({file:f.file,sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(root,f.file))).digest('hex'),expected:f.sha256}));
if(sources.some(s=>s.sha256!==s.expected))throw Error('Functional source changed');if(comparison.some(c=>c.before!==c.after))throw Error('Unexpected classification change');
const readLog=name=>{const b=fs.readFileSync(path.join(__dirname,name));return b.toString(b[0]===255&&b[1]===254?'utf16le':'utf8').replaceAll('\r\n','\n');};
const totals=name=>Object.fromEntries([...readLog(name).matchAll(/^# (tests|pass|fail|skipped) (\d+)$/gm)].map(m=>[m[1],Number(m[2])]));
const tests={compatibility:totals('compatibility-final.log'),recordings:totals('recordings-final.log')};if(tests.compatibility.pass!==69||tests.recordings.pass!==65||tests.compatibility.fail!==0||tests.recordings.fail!==0)throw Error('Test receipt incomplete');
const summary={evidenceAt:evidence.at,evidenceSha256:crypto.createHash('sha256').update(fs.readFileSync(source)).digest('hex'),runtimeChanged:false,deployed:false,postgresAccess:false,realDvrRequests:0,before,after,classificationChanges:0,confirmedLossesPreserved:comparison.filter(c=>c.before==='no_video'&&c.after==='no_video').length,liteChannels:cohort.length,liteModelFirmwareGroups:new Set(cohort.map(c=>c.model+'|'+c.firmware)).size,tests,sources};
fs.writeFileSync(__dirname+'/COMPARACION.json',JSON.stringify(comparison,null,2)+'\n');fs.writeFileSync(__dirname+'/COHORTE-LITE.json',JSON.stringify(cohort,null,2)+'\n');fs.writeFileSync(__dirname+'/RESULTADO.json',JSON.stringify(summary,null,2)+'\n');
fs.writeFileSync(__dirname+'/COMPARACION.csv','\uFEFFsucursal,modelo,firmware,canal,resDesc,antes,despues,motivo\r\n'+comparison.map(c=>[c.branch,c.model,c.firmware,c.number,c.resDesc,c.before,c.after,c.reason].map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n');
console.log(JSON.stringify({before,after,classificationChanges:0,tests,liteChannels:cohort.length,runtimeChanged:false,deployed:false}));
})();
