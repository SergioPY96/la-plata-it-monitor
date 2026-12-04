const fs=require('node:fs'),path=require('node:path');
let s=fs.readFileSync(path.resolve(__dirname,'../monitoring-updater-20261126/start-lab.cjs'),'utf8');
for(const [a,b]of [["process.env.LAPLATA_LAB_INSTANCE||'updater019020'","process.env.LAPLATA_LAB_INSTANCE||'updater019020-guardnative'"],["'-accel','tcg,thread=multi'","'-accel','whpx'"],["networkRestricted:true,sourceDiskPreserved:true","networkRestricted:true,sourceDiskPreserved:true,accelerator:'whpx',automaticFallback:false"]]){if(!s.includes(a))throw Error('Launcher source changed');s=s.replace(a,b);}
fs.writeFileSync(__dirname+'/launch-native.cjs',s);
