// Investigation fixtures only. No network, database or production changes.
const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{const p=await import('../../../backend/src/adapters/recorders/hikvision/parse.js');const results=[];
 for(const [name,entry,expected]of [
  ['known_resolution',{id:1,resDesc:'HD720P25'},'signal_present'],
  ['confirmed_loss',{id:1,resDesc:'NO VIDEO'},'no_video'],
  ['PAL_insufficient',{id:1,resDesc:'PAL'},'unverified'],
  ['missing_resolution',{id:1},'unverified'],
  ['unknown_resolution',{id:1,resDesc:'FICTITIOUS_UNVALIDATED'},'unverified'],
  ['disabled_metadata_currently_discarded',{id:1,resDesc:'PAL',videoInputEnabled:false},'unverified']]){
  const value=p.legacyChannels({VideoInputChannelList:{VideoInputChannel:entry}})[0];assert.equal(value.state,expected);results.push({name,input:entry,result:value});
 }
 assert.throws(()=>p.modernChannels(p.parsePayload('{}')));
 const booleanDisabled=p.modernChannels({ChanStatus:[{chanNo:1,online:1,signal:0,enable:false}]})[0];
 assert.equal(booleanDisabled.enabled,null);results.push({name:'modern_boolean_disable_not_recognized',result:booleanDisabled,warning:'Synthetic compatibility gap. Current fleet uses legacy; does not prove a real DVR returns this shape.'});
 const report={passed:true,fixtures:results,http200EmptyRejected:true,networkRequests:0,databaseWrites:0,productionModified:false};fs.writeFileSync(__dirname+'/PARSER-OBSERVADO.json',JSON.stringify(report,null,2));console.log(JSON.stringify({passed:true,fixtures:results.length,http200EmptyRejected:true,networkRequests:0}));
})().catch(e=>{console.error(e);process.exitCode=1;});
