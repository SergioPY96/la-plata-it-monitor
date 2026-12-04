// Credentials live only in this process. No passwords in files, argv or logs.
const fs=require('node:fs'),net=require('node:net'),cp=require('node:child_process'),crypto=require('node:crypto');
const askpass=process.argv[2];if(!fs.existsSync(askpass))throw Error('askpass_helper_missing');
const pipe='\\\\.\\pipe\\laplata-ssh-'+crypto.randomUUID(),nonce=crypto.randomBytes(32).toString('hex');let password='',authInput=Buffer.alloc(0),busy=false,count=0;
process.stdin.setRawMode?.(true);process.stdin.resume();process.stdout.write('AUTH_INPUT_READY\n');
process.stdin.on('data',function input(b){authInput=Buffer.concat([authInput,b]);if(authInput.length>512)process.exit(1);if(!/[\r\n]/.test(authInput.toString()))return;password=authInput.toString().replace(/[\r\n]+$/,'');authInput.fill(0);authInput=Buffer.alloc(0);process.stdin.off('data',input);start();});
function start(){
 const server=net.createServer(socket=>{let bytes=Buffer.alloc(0);socket.on('data',b=>{bytes=Buffer.concat([bytes,b]);if(bytes.length>1000000)return socket.destroy();if(!bytes.includes(10))return;let m;try{m=JSON.parse(bytes.toString().trim());}catch{return socket.destroy();}bytes=Buffer.alloc(0);if(typeof m.nonce!=='string'||m.nonce.length!==nonce.length||!crypto.timingSafeEqual(Buffer.from(m.nonce),Buffer.from(nonce)))return socket.destroy();
 if(m.action==='askpass'){socket.end(password+'\n');return;}
 if(m.action==='close'){socket.end('{"closed":true}\n');password='';server.close();setTimeout(()=>process.exit(0),100);return;}
 if(busy||count++>30)return socket.end('{"error":"broker_busy_or_limit"}\n');busy=true;
 const env={...process.env,SSH_ASKPASS:askpass,SSH_ASKPASS_REQUIRE:'force',DISPLAY:'local',LAPLATA_AUTH_PIPE:pipe,LAPLATA_AUTH_NONCE:nonce};
 const common=['-o','StrictHostKeyChecking=yes','-o','PreferredAuthentications=password','-o','PubkeyAuthentication=no','-o','NumberOfPasswordPrompts=1','-o','ConnectTimeout=8'];
 let executable,args;
 if(m.action==='exec'&&typeof m.code==='string'&&m.code.length<800000){
 const relay='import json,sys,subprocess,time;v=json.load(sys.stdin);p=subprocess.Popen(["sudo","-S","-p","","/usr/bin/python3","-c","import sys,base64;exec(compile(base64.b64decode(sys.stdin.buffer.read()),str(123),str(\\\"exec\\\")))"],stdin=subprocess.PIPE);p.stdin.write((v["password"]+"\\n").encode());p.stdin.flush();time.sleep(0.5);p.stdin.write(v["code"].encode());p.stdin.close();sys.exit(p.wait())';
 executable='ssh.exe';args=[...common,'lpsupp@10.0.111.140',"/usr/bin/python3 -c '"+relay+"'"];
 }
 else{busy=false;return socket.end('{"error":"invalid_operation"}\n');}
 let child;try{child=cp.spawn(executable,args,{env,windowsHide:true,stdio:['pipe','pipe','pipe']});}catch{busy=false;return socket.end('{"status":255,"error":"ssh_spawn_failed"}\n');}let out='',err='',ended=false;const timer=setTimeout(()=>child.kill(),Math.min(Math.max(Number(m.timeout)||120000,1000),7200000));
 if(m.action==='exec')child.stdin.end(JSON.stringify({password,code:Buffer.from(m.code).toString('base64')}));else child.stdin.end();
 child.stdout.on('data',b=>{out+=b;if(out.length>16000000)child.kill();});child.stderr.on('data',b=>{err+=b;if(err.length>200000)child.kill();});
 function done(status){if(ended)return;ended=true;clearTimeout(timer);busy=false;const clean=s=>password?s.split(password).join('[REDACTED]'):s;socket.end(JSON.stringify({status,stdout:clean(out),stderr:clean(err)})+'\n');}
 child.on('error',()=>done(255));child.on('exit',code=>done(code));
 });});server.listen(pipe,()=>process.stdout.write('BROKER_READY\n'));
 let control='';process.stdin.on('data',b=>{control+=b.toString();if(control.length>1000000)process.exit(1);if(!/[\r\n]/.test(control))return;let m;try{m=JSON.parse(control.trim());}catch{control='';process.stdout.write('INVALID_CONTROL_JSON\n');return;}control='';if(!/^[A-Z][A-Z0-9-]*\.json$/.test(m.output||'')){process.stdout.write('INVALID_OUTPUT\n');return;}const file=__dirname+'/'+m.output;if(fs.existsSync(file)){process.stdout.write('OUTPUT_EXISTS\n');return;}const connection=net.connect(pipe);let response='';connection.on('connect',()=>connection.write(JSON.stringify({...m,nonce})+'\n'));connection.on('data',b=>{response+=b;if(response.length>17000000)connection.destroy();});connection.on('end',()=>{try{const v=JSON.parse(response);fs.writeFileSync(file,JSON.stringify(v,null,2)+'\n');process.stdout.write(JSON.stringify({completed:true,status:v.status,output:m.output})+'\n');}catch{process.stdout.write('BROKER_RESPONSE_FAILED\n');}});});
 setTimeout(()=>{password='';server.close();process.exit(0);},7200000);
}
