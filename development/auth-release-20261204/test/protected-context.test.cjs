const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const C=require('../linux/protected-context.cjs');
test('backup hash streams all bytes with at most 64 KiB reads, never readFileSync',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-hash-regression-')),file=path.join(dir,'ciphertext.cms'),block=crypto.randomBytes(65536),expected=crypto.createHash('sha256'),fd=fs.openSync(file,'wx');
 try{for(let i=0;i<128;i++){fs.writeSync(fd,block);expected.update(block);}}finally{fs.closeSync(fd);}
 const oldRead=fs.readSync,oldWhole=fs.readFileSync;let bytes=0,reads=0;
 try{fs.readFileSync=()=>{throw Error('whole ciphertext buffered');};fs.readSync=(fd,b,offset,length,pos)=>{assert.ok(length<=65536);reads++;const n=oldRead(fd,b,offset,length,pos);bytes+=n;return n;};assert.equal(C.hash(file),expected.digest('hex'));assert.equal(bytes,8388608);assert.equal(reads,129);}
 finally{fs.readSync=oldRead;fs.readFileSync=oldWhole;fs.unlinkSync(file);fs.rmdirSync(dir);}
});
test('hash releases its descriptor when a read fails',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-hash-failure-')),file=path.join(dir,'ciphertext.cms');fs.writeFileSync(file,'fixture');const oldRead=fs.readSync,oldClose=fs.closeSync;let closed=false;
 try{fs.readSync=()=>{throw Error('controlled read error');};fs.closeSync=fd=>{closed=true;return oldClose(fd);};assert.throws(()=>C.hash(file),/controlled read error/);assert.equal(closed,true);}
 finally{fs.readSync=oldRead;fs.closeSync=oldClose;fs.unlinkSync(file);fs.rmdirSync(dir);}
});
