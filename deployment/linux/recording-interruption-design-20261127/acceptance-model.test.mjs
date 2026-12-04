// Conceptual acceptance model only. Not imported by the application; no I/O, HTTP or SQL.
import test from 'node:test';import assert from 'node:assert/strict';
const base={id:1,target:'dvr-channel',policy:'p1',mode:'continuous',actualQuery:true,source:'automatic',authenticated:true,timeVerified:true,policyVerified:true,fresh:true,coverageComplete:true,expectedNow:true,currentTail:true,gap:true,matureEnd:100,segmentEnd:null,triggerVerified:false,triggerLinked:false};
function classify(e){
 if(!e.actualQuery||e.source!=='automatic'||!e.authenticated||!e.timeVerified||!e.policyVerified||!e.fresh||e.error)return 'unknown';
 if(!e.expectedNow)return 'not_expected';
 if(!e.coverageComplete||!e.currentTail)return 'unknown';
 if(e.tailCovered&&Number.isFinite(e.segmentEnd))return 'positive';
 if(e.mode==='continuous'&&e.gap)return 'failure';
 if(['motion','event'].includes(e.mode)&&e.triggerVerified&&e.triggerLinked&&e.gap)return 'failure';
 return 'unknown';
}
function step(s,e){if(e.id<=s.lastId)return s;const next={...s,lastId:e.id,history:s.history.slice()};
 if(s.target!==e.target||s.policy!==e.policy){next.failures=0;next.successes=0;next.target=e.target;next.policy=e.policy;next.watermark=null;}
 const kind=classify(e),positive=kind==='positive'&&(!next.open||e.segmentEnd>next.failureBoundary)&&(next.watermark===null||e.segmentEnd>next.watermark);
 if(kind==='failure')next.failureBoundary=Math.max(next.failureBoundary,e.matureEnd);
 next.failures=kind==='failure'?Math.min(2,next.failures+1):0;next.successes=positive?Math.min(2,next.successes+1):0;
 if(positive)next.watermark=e.segmentEnd;
 if(!next.open&&next.failures===2){next.open=true;next.history.push('opened');}
 else if(next.open&&next.successes===2){next.open=false;next.history.push('recovered');}
 return next;
}
const initial=()=>({target:'dvr-channel',policy:'p1',lastId:0,failures:0,successes:0,watermark:null,failureBoundary:0,open:false,history:[]});
test('Two distinct fresh automatic failures open one incident',()=>{let s=step(initial(),base);assert.equal(s.open,false);s=step(s,{...base,id:2});assert.equal(s.open,true);s=step(s,{...base,id:3});assert.deepEqual(s.history,['opened']);});
test('Duplicate or older check cannot be a second confirmation',()=>{const s=step(initial(),base);assert.strictEqual(step(s,base),s);assert.strictEqual(step(s,{...base,id:0}),s);});
test('Cached/manual/not executed/old/unauthenticated observations never confirm a failure',()=>{for(const extra of [{actualQuery:false},{source:'manual'},{fresh:false},{authenticated:false}])assert.equal(classify({...base,...extra}),'unknown');});
test('Timeout and incomplete pagination break confirmation and never resolve an open incident',()=>{let s=step(step(initial(),base),{...base,id:2});s=step(s,{...base,id:3,error:'timeout'});s=step(s,{...base,id:4,coverageComplete:false});assert.equal(s.open,true);assert.equal(s.failures,0);assert.equal(s.successes,0);});
test('Motion without proven linked activity does not become a recording failure',()=>{assert.equal(classify({...base,mode:'motion'}),'unknown');assert.equal(classify({...base,mode:'motion',triggerVerified:true}),'unknown');});
test('Event without proven linked trigger does not become a recording failure',()=>assert.equal(classify({...base,mode:'event'}),'unknown'));
test('Motion or event can confirm absence only for a verified linked trigger and complete mature window',()=>{for(const mode of ['motion','event'])assert.equal(classify({...base,mode,triggerVerified:true,triggerLinked:true}),'failure');});
test('No scheduled demand or disabled schedule does not close an earlier interruption',()=>{let s=step(step(initial(),base),{...base,id:2});s=step(s,{...base,id:3,expectedNow:false});assert.equal(s.open,true);assert.equal(s.successes,0);});
test('Wrong clock or unknown schedule blocks both failure and recovery evidence',()=>{assert.equal(classify({...base,timeVerified:false}),'unknown');assert.equal(classify({...base,policyVerified:false,tailCovered:true,segmentEnd:50}),'unknown');});
test('Policy or target changes reset streaks without deleting the existing incident/history',()=>{let s=step(step(initial(),base),{...base,id:2});s=step(s,{...base,id:3,policy:'p2'});assert.equal(s.open,true);assert.equal(s.failures,1);assert.deepEqual(s.history,['opened']);});
test('Two post-interruption positive checks with advancing segment evidence recover once',()=>{let s=step(step(initial(),base),{...base,id:2});s=step(s,{...base,id:3,gap:false,tailCovered:true,segmentEnd:200});assert.equal(s.open,true);s=step(s,{...base,id:4,gap:false,tailCovered:true,segmentEnd:260});assert.equal(s.open,false);assert.deepEqual(s.history,['opened','recovered']);});
test('Fresh calls returning the same old segment are not two recovery observations',()=>{let s=step(step(initial(),base),{...base,id:2});s=step(s,{...base,id:3,gap:false,tailCovered:true,segmentEnd:200});s=step(s,{...base,id:4,gap:false,tailCovered:true,segmentEnd:200});assert.equal(s.open,true);assert.equal(s.successes,0);});
test('Even advancing old clips cannot recover if both are before the last confirmed missing period',()=>{let s=step(step(initial(),base),{...base,id:2});for(const [id,segmentEnd]of [[3,20],[4,50]])s=step(s,{...base,id,gap:false,tailCovered:true,segmentEnd});assert.equal(s.open,true);assert.equal(s.successes,0);});
test('An old internal gap is not an active tail interruption',()=>assert.equal(classify({...base,currentTail:false}),'unknown'));
test('Historical gap remains recorded but cannot prevent recovery of current recording',()=>{let s=step(step(initial(),base),{...base,id:2});for(const id of [3,4])s=step(s,{...base,id,gap:false,tailCovered:true,segmentEnd:id*100,historicalGap:true});assert.equal(s.open,false);assert.deepEqual(s.history,['opened','recovered']);});
test('HDD normal or recovered camera signal alone are not recording evidence',()=>{assert.equal(classify({...base,coverageComplete:false,hdd:'normal',signal:'signal_present'}),'unknown');assert.equal(classify({...base,hdd:'normal',signal:'signal_present'}),'failure');});
test('Camera loss and HDD failure do not erase independent segment evidence',()=>assert.equal(classify({...base,tailCovered:true,segmentEnd:100,signal:'no_video',hdd:'error'}),'positive'));
