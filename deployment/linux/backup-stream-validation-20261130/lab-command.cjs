const fs=require('fs'),cp=require('child_process'),path=require('path');
const file=path.resolve(process.argv[2]);if(!file.startsWith(__dirname+path.sep))throw Error('local_lab_input_only');
const result=cp.spawnSync(process.execPath,[__dirname+'/../restore-cursor-20261126/lab-ssh.cjs'],{input:fs.readFileSync(file),encoding:'utf8',timeout:45000,maxBuffer:3000000,env:{...process.env,LAPLATA_LAB_INSTANCE:'updater019020-finalpilot'}});
fs.writeFileSync(file+'.log',(result.stdout||'')+(result.stderr||''));process.stdout.write((result.stdout||'').slice(-16000));process.stderr.write((result.stderr||'').slice(-2000));process.exitCode=result.status??1;
