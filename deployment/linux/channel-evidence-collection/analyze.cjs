// Offline analysis of allowlisted exports. Never connects to a device or changes a signal state.
function analyze(records){
 const groups=new Map();
 for(const r of records){
  const key=r.model+' / '+r.firmware;
  if(!groups.has(key))groups.set(key,{profile:key,records:0,kinds:{},roots:new Set(),paired:0,numbering:{one_based:0,zero_based:0,unmatched:0},referenceAgreements:0,referenceConflicts:0,candidates:new Map()});
  const g=groups.get(key);g.records++;g.kinds[r.response_kind]=(g.kinds[r.response_kind]||0)+1;
  for(const root of r.structure?.roots||[])g.roots.add(root);
  const legacy=r.legacy_pair;if(!Array.isArray(legacy)||!legacy.length)continue;g.paired++;
  const samples=(r.structure?.samples||[]).filter(s=>Number.isInteger(s.fields?.chanNo?.value));
  const ids=samples.map(s=>s.fields.chanNo.value).sort((a,b)=>a-b);
  const unique=new Set(ids).size===ids.length;
  const base=unique&&ids.length===legacy.length&&ids.every((n,i)=>n===i+1)?1:unique&&ids.length===legacy.length&&ids.every((n,i)=>n===i)?0:null;
  if(base===null){g.numbering.unmatched++;continue;}g.numbering[base?'one_based':'zero_based']++;
  for(const c of legacy){
   const sample=samples.find(s=>s.fields.chanNo.value===c.number-(base===0?1:0));
   const online=sample?.fields.online,signal=sample?.fields.signal;
   if(online?.type!=='number'||online.value!==1||signal?.type!=='number'||![0,1].includes(signal.value))continue;
   if(['signal_present','normal','no_video'].includes(c.state)){
    if((c.state==='no_video')===(signal.value===1))g.referenceAgreements++;else g.referenceConflicts++;
   }else if(c.state==='unverified'){
    const family=c.resolution==='PAL'?'PAL':/1080P.*LITE|1080PLITE/i.test(c.resolution||'')?'Lite':'other';
    g.candidates.set(r.device_key+':'+c.number,family);
   }
  }
 }
 return [...groups.values()].map(g=>({...g,roots:[...g.roots],candidateChannels:g.candidates.size,candidateFamilies:[...g.candidates.values()].reduce((a,k)=>(a[k]=(a[k]||0)+1,a),{}),candidates:undefined}));
}
module.exports={analyze};
