// Mediciones y decisiones: sin cuotas ficticias ni borrados automaticos.
const fs=require('node:fs'),path=require('node:path');
const policy=require('./policy.json');const GiB=2**30;
function evaluate(snapshot){
 const reasons=[],warnings=[];
 if(!snapshot||!Number.isFinite(snapshot.freeBytes)||!Number.isFinite(snapshot.freeInodes))return {ok:false,reasons:['storage_unavailable'],warnings};
 if(snapshot.freeBytes<policy.storage.minimumFreeGiB*GiB)reasons.push('root_free_low');
 else if(snapshot.freeBytes<policy.storage.warnFreeGiB*GiB)warnings.push('root_free_warning');
 if(snapshot.freeInodes<policy.storage.minimumFreeInodes)reasons.push('inodes_low');
 for(const [name,limits] of Object.entries(policy.storage.areas)){
  const bytes=snapshot[name];if(!Number.isFinite(bytes)||bytes<0)reasons.push(name+'_unavailable');
  else if(bytes>=limits.stopGiB*GiB)reasons.push(name+'_growth_limit');
  else if(bytes>=limits.warnGiB*GiB)warnings.push(name+'_growth_warning');
 }
 return {ok:reasons.length===0,reasons,warnings,hardQuotas:false};
}
function scan(root,{maxEntries=policy.storage.maxScanEntries,deadlineMs=policy.storage.scanDeadlineMs,links={},immutable=false}={}){
 const start=Date.now(),queue=[root],seen=new Set();let entries=0,bytes=0;const device=fs.lstatSync(root).dev;
 while(queue.length){const file=queue.pop();if(++entries>maxEntries||Date.now()-start>deadlineMs)throw Error('scan_limit');
  const s=fs.lstatSync(file);if(s.isSymbolicLink()){if(links[file]&&s.uid===0&&fs.realpathSync(file)===links[file])continue;throw Error('unexpected_link');}if(s.dev!==device||!s.isDirectory()&&!s.isFile())throw Error('unexpected_storage_entry');if(immutable&&(s.uid!==0||(s.mode&0o022)))throw Error('unsafe_immutable_file');
  if(s.isDirectory()){for(const name of fs.readdirSync(file)){queue.push(path.join(file,name));if(queue.length>maxEntries)throw Error('scan_limit');}}
  else{const key=s.dev+':'+s.ino;if(!seen.has(key)){seen.add(key);bytes+=Math.max(s.size,Number.isFinite(s.blocks)?s.blocks*512:0);}}
 }
 return bytes;
}
function securePath(file,{directory=false,secret=false,allowSymlink=false}={}){
 const absolute=path.resolve(file);let cursor=absolute;
 while(true){const s=fs.lstatSync(cursor);if(s.isSymbolicLink()&&!allowSymlink||s.uid!==0||(s.mode&0o022))throw Error('unsafe_path');const parent=path.dirname(cursor);if(parent===cursor)break;cursor=parent;}
 const s=fs.statSync(absolute);if(directory&&!s.isDirectory()||!directory&&!s.isFile()||secret&&(s.mode&0o007))throw Error('unsafe_type_or_mode');
 return s;
}
function backupCapacity(snapshot){const status=evaluate(snapshot);if(!status.ok)throw Error('storage_blocked');return Math.floor(Math.min(policy.backup.maximumSingleGiB*GiB,policy.storage.areas.backups.stopGiB*GiB-snapshot.backups,snapshot.freeBytes-policy.storage.minimumFreeGiB*GiB));}
module.exports={evaluate,scan,securePath,backupCapacity,GiB};