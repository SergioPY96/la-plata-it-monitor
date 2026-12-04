const fs=require('fs'),file=__dirname+'/simulate.cjs';let s=fs.readFileSync(file,'utf8');function change(a,b){if(!s.includes(a))throw Error('Simulation baseline differs: '+a);s=s.replace(a,b)}
change("cfg.signal?known.slice(0,10)","cfg.signal?Array.from({length:Math.min(10,known.length)},(_,i)=>known[Math.floor(i*known.length/Math.min(10,known.length))])");
change('const start=faultStart+phase.get(device);','const start=faultStart;');change("const start=component==='signal'?faultStart+phase.get(device):faultStart;","const start=faultStart;");change("t-(component==='signal'?faultEnd+phase.get(device):faultEnd)","t-faultEnd");
change('prior.open=true;const start=','prior.open=true;delete prior.firstBad;const start=');
change("else{j.pending=false;j.next=t;j.due=Math.max(t,j.started+j.period);}","else{j.pending=false;j.next=t;j.due=Math.max(t,j.seriesStart+j.period);if(j.kind==='recording'){delete j.remaining;delete j.pages;}} ");
change('m.lag.push(j.started-j.scheduled);m.duration.push(t-j.started);','m.lag.push(j.seriesStart-j.plannedDue);m.duration.push(t-j.seriesStart);');
change('m.gaps.push(j.started-lastStart.get(key))','m.gaps.push(j.seriesStart-lastStart.get(key))');change('lastStart.set(key,j.started)','lastStart.set(key,j.seriesStart)');
change('ready.sort((a,b)=>(a.confirmation?0:!isMaint(a)?1:2)-(b.confirmation?0:!isMaint(b)?1:2)||a.due-b.due||a.device-b.device);',"const priority=j=>j.confirmation?0:isMaint(j)?t-j.due>=({clock:15,hdd:30,recording:60,identity:300}[j.kind])?.5:2:1;ready.sort((a,b)=>(cfg.oldPolicy?0:priority(a)-priority(b))||a.due-b.due||a.device-b.device);");
change("j.scheduled=j.due;j.started=t;", "j.scheduled=j.due;j.started=t;if(j.kind!=='recording'||j.remaining===undefined||j.freshRecording){j.seriesStart=t;j.plannedDue=j.due;}delete j.freshRecording;");
change("j.remaining=cfg.recordHeavy?45:","j.freshRecording=true;j.remaining=cfg.recordHeavy?45:");
change("if(j.kind==='tcp')duration=cfg.slowOthers?.15:.02;", "if(j.kind==='tcp')duration=cfg.otherOutage?1.5:cfg.slowOthers?.15:.02;");
change("{name:'split-63-old-dispatch-1s',rate:1,burst:1,signal:true}","{name:'split-63-old-dispatch-1s',rate:1,burst:1,signal:true,oldPolicy:true}");
change("{name:'63-heavy-recording-unsliced'", "{name:'65-and-650-other-outage-8s-study-only',rate:8,burst:2,dvrs:65,other:650,otherInterval:300,signal:true,otherOutage:true},\n {name:'63-heavy-recording-unsliced'");
fs.writeFileSync(file,s);
