const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const samples=JSON.parse(fs.readFileSync(path.join(__dirname,'replay-samples.json'))).samples;
const clock=()=>import(pathToFileURL(path.resolve(__dirname,'../../../backend/src/diagnostics/clock.js')));
test('real branch 18 readings confirm recovery only on the second verified correct timezone',async()=>{
 const {clockTransition}=await clock();let state={};const counts=[];for(const s of samples.filter(x=>x.branch===18)){state=clockTransition(state,s.details,s.finished_at,'same-target');counts.push(state.timezone.normal_streak);}assert.deepEqual(counts,[0,1,2]);assert.equal(state.timezone.confirmed_level,'normal');
});
test('real branches 20,21,22 remain critical-confirmed after their first satisfactory reading',async()=>{
 const {clockTransition}=await clock();for(const branch of [20,21,22]){let state={};for(const s of samples.filter(x=>x.branch===branch))state=clockTransition(state,s.details,s.finished_at,'same-target');assert.equal(state.timezone.normal_streak,1);assert.equal(state.timezone.confirmed_level,'critical');}
});
test('an unverifiable query or excessive gap cannot replace the required consecutive recovery evidence',async()=>{
 const {clockTransition}=await clock(),rows=samples.filter(x=>x.branch===18);let state=clockTransition({},rows[1].details,rows[1].finished_at,'same-target');
 state=clockTransition(state,{state:'unverifiable'},new Date(Date.parse(rows[1].finished_at)+60000).toISOString(),'same-target');state=clockTransition(state,rows[2].details,rows[2].finished_at,'same-target');assert.equal(state.timezone.normal_streak,1);
 const good=clockTransition({},rows[1].details,rows[1].finished_at,'same-target');const gap=clockTransition(good,rows[2].details,new Date(Date.parse(rows[1].finished_at)+1350001).toISOString(),'same-target');assert.equal(gap.timezone.normal_streak,1);
});
