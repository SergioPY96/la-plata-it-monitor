// Disposable Ubuntu emulator. Only a loopback SSH forward and a whitelisted
// package proxy are reachable; user-mode networking has restrict=on.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),https=require('node:https'),{spawn,spawnSync}=require('node:child_process'),crypto=require('node:crypto');
const dir=path.join(process.env.LOCALAPPDATA,'LaPlataMonitorLabs','phase11'),qemu=path.join(dir,'qemu');
const key=path.join(dir,'lab-key'),meta=path.join(dir,'runtime.json');
const get=url=>new Promise((resolve,reject)=>{https.get(url,{timeout:20000},r=>{if(r.statusCode!==200){r.resume();reject(Error('HTTP '+r.statusCode));return;}const chunks=[];r.on('data',b=>chunks.push(b));r.on('end',()=>resolve(Buffer.concat(chunks)));r.on('error',reject);}).on('error',reject);});
async function main(){
 for(const [name,algorithm,expected] of [['qemu.exe','sha512','5bcf9eed634e8575a37b74f445af41a2fe4106da512d0c30c368301d4c105037fdfab40a5287367a28a957624cddebbc8c07e16c88ab6634f554cdf3d16bf543'],['ubuntu.img','sha256','d80fe50055e780901549d0dfab203551d79e31cb0fa9ac2b4d45efa1e8a51052']])if(crypto.createHash(algorithm).update(fs.readFileSync(path.join(dir,name))).digest('hex')!==expected)throw Error('Unverified local emulator input');
 try{const s=fs.readFileSync(meta,'utf8'),old=JSON.parse(s);process.kill(old.pid,0);throw Error('Local emulator already running');}catch(error){if(error.message==='Local emulator already running')throw error;if(!['ENOENT','ESRCH'].includes(error.code))throw error;}
 if(!fs.existsSync(key)){const r=spawnSync('ssh-keygen',['-t','ed25519','-N','','-f',key,'-C','disposable-monitor-lab'],{windowsHide:true,stdio:'ignore'});if(r.status)throw Error('Lab key generation failed');}
 const pub=fs.readFileSync(key+'.pub','utf8').trim();
 if(!fs.existsSync(path.join(dir,'overlay.qcow2'))){for(const args of [['create','-f','qcow2','-F','qcow2','-b',path.join(dir,'ubuntu.img'),path.join(dir,'overlay.qcow2')],['resize',path.join(dir,'overlay.qcow2'),'12G']]){const r=spawnSync(path.join(qemu,'qemu-img.exe'),args,{windowsHide:true,stdio:'ignore'});if(r.status)throw Error('Overlay creation failed');}}
 const userData=`#cloud-config
hostname: monitor-phase11-lab
manage_etc_hosts: true
ssh_pwauth: false
users:
  - name: lab
    lock_passwd: true
    shell: /bin/bash
    sudo: ALL=(ALL) NOPASSWD:ALL
    ssh_authorized_keys:
      - ${pub}
apt:
  http_proxy: http://10.0.2.100
package_update: true
packages:
  - postgresql-16
  - postgresql-client-16
  - openssl
  - openssh-server
  - curl
runcmd:
  - [ sh, -c, 'curl --fail --retry 5 http://10.0.2.100/node.tar.xz -o /tmp/node.tar.xz && mkdir -p /opt/node && tar -xJf /tmp/node.tar.xz -C /opt/node --strip-components=1 && ln -s /opt/node/bin/node /usr/local/bin/node && ln -s /opt/node/bin/npm /usr/local/bin/npm' ]
  - [ sh, -c, 'touch /home/lab/setup-complete' ]
`;
 const allowed=new Set(['archive.ubuntu.com','security.ubuntu.com','ports.ubuntu.com']);
 const server=http.createServer((req,res)=>{
  if(req.url==='/user-data'){res.end(userData);return;}if(req.url==='/meta-data'){res.end('instance-id: monitor-phase11-20261125\nlocal-hostname: monitor-phase11-lab\n');return;}if(['/vendor-data','/network-config'].includes(req.url)){res.end('');return;}
  if(req.url==='/node.tar.xz'){const file=path.join(dir,'node.tar.xz');if(!fs.existsSync(file)){res.writeHead(503);res.end('Pending verified Node input');return;}fs.createReadStream(file).pipe(res);return;}
  let url;try{url=new URL(req.url);}catch{res.writeHead(404);res.end();return;}
  if(!allowed.has(url.hostname)||url.protocol!=='http:'||url.port||!/^\/(?:ubuntu|ubuntu-ports)\//.test(url.pathname)||!['GET','HEAD'].includes(req.method)){res.writeHead(403);res.end('Lab egress denied');return;}
  const out=https.request('https://'+url.hostname+url.pathname+url.search,{method:req.method,timeout:20000},reply=>{res.writeHead(reply.statusCode,{'Content-Type':reply.headers['content-type']||'application/octet-stream'});reply.pipe(res);});out.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end();});out.on('timeout',()=>out.destroy());out.end();
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
 const vars=path.join(dir,'uefi-vars.fd');if(!fs.existsSync(vars))fs.copyFileSync(path.join(qemu,'share/edk2-i386-vars.fd'),vars);
 const sshPort=22442,args=['-accel','tcg,thread=multi','-machine','q35','-cpu','max','-m','3072','-smp','2','-display','none','-serial','file:'+path.join(dir,'console.log'),'-monitor','none','-drive','if=pflash,format=raw,readonly=on,file='+path.join(qemu,'share/edk2-x86_64-code.fd'),'-drive','if=pflash,format=raw,file='+vars,'-drive','file='+path.join(dir,'overlay.qcow2')+',format=qcow2,if=virtio','-netdev',`user,id=n0,restrict=on,hostfwd=tcp:127.0.0.1:${sshPort}-:22,guestfwd=tcp:10.0.2.100:80-tcp:127.0.0.1:${port}`,'-device','virtio-net-pci,netdev=n0','-smbios','type=1,serial=ds=nocloud;s=http://10.0.2.100/'];
 const log=fs.openSync(path.join(dir,'qemu.log'),'a'),child=spawn(path.join(qemu,'qemu-system-x86_64.exe'),args,{windowsHide:true,stdio:['ignore',log,log]});fs.closeSync(log);
 fs.writeFileSync(meta,JSON.stringify({pid:child.pid,proxyPid:process.pid,sshPort,proxyPort:port,networkRestricted:true,emulated:true,keyFile:key,startedAt:new Date().toISOString()},null,2));console.log('Disposable VM started; restricted user network, loopback SSH '+sshPort);
 const stop=()=>{child.kill();server.close();};process.on('SIGTERM',stop);process.on('SIGINT',stop);child.on('exit',()=>server.close());
 // Node tarball is independently SHA-256 verified against its official list.
 try{const version='v24.18.1',name='node-'+version+'-linux-x64.tar.xz',sums=(await get('https://nodejs.org/dist/'+version+'/SHASUMS256.txt')).toString(),expected=sums.split(/\r?\n/).find(l=>l.endsWith('  '+name))?.split(/\s+/)[0];if(!expected)throw Error('Missing pinned Node checksum');const data=await get('https://nodejs.org/dist/'+version+'/'+name);const actual=crypto.createHash('sha256').update(data).digest('hex');if(actual!==expected)throw Error('Node checksum mismatch');fs.writeFileSync(path.join(dir,'node.tar.xz'),data);fs.writeFileSync(path.join(dir,'node-integrity.json'),JSON.stringify({version,name,sha256:actual}));console.log('Node '+version+' verified');}catch(error){console.log('Node input unavailable: '+error.message);}
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
