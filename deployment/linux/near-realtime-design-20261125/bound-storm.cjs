const fs=require('fs'),f=__dirname+'/simulate.cjs';let s=fs.readFileSync(f,'utf8');function change(a,b){if(!s.includes(a))throw Error('Model mismatch: '+a);s=s.replace(a,b)}
change('branch:n+1,simulatedAdditional:true','branch:[46,55][n-63],simulatedAdditional:true');
change('let jobId=0,tokens=cfg.rate||2,','let jobId=0,confirmTokens=2,tokens=cfg.rate||2,');
change('tokens=Math.min(cfg.burst||2,tokens+(cfg.rate||2)*step);','tokens=Math.min(cfg.burst||2,tokens+(cfg.rate||2)*step);confirmTokens=Math.min(2,confirmTokens+.5*step);');
change("if(running.some(r=>r.device===j.device))continue;if(isMaint(j)","if(running.some(r=>r.device===j.device))continue;if(j.confirmation&&confirmTokens<1)continue;if(isMaint(j)");
change('running.push(j);tokens--;starts++;','running.push(j);tokens--;if(j.confirmation)confirmTokens--;starts++;');
change("{name:'65-and-650-other-300s-admission-2s'","{name:'65-and-130-infrastructure-60s',rate:2,dvrs:65,other:130,otherInterval:60,signal:true},\n {name:'65-and-650-other-300s-admission-2s'");
change('Recorded compatible endpoint samples +50ms preparation, +50ms simulated finish overhead.','Recorded compatible endpoint samples +50ms preparation, +50ms simulated finish overhead. Confirmation bucket 0.5/s, burst 2. Aging for maintenance.');
fs.writeFileSync(f,s);
