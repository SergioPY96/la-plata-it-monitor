const test=require('node:test'),fs=require('node:fs'),path=require('node:path'),{Pool}=require('../../../node_modules/pg');
test('full local persistent authentication integration',async t=>{
 const dir=process.env.AUTH_LAB_DIR;if(!dir||!path.basename(dir).startsWith('laplata-persistent-auth-'))throw Error('ISOLATED_LAB_REQUIRED');
 const pool=new Pool({host:'127.0.0.1',port:Number(process.env.AUTH_LAB_PORT),database:'laplata_auth_lab',user:'auth_lab',max:1});
 try{const found=(await pool.query("SELECT current_setting('data_directory') dir")).rows[0].dir;if(path.resolve(found).toLowerCase()!==path.resolve(dir,'pg').toLowerCase())throw Error('WRONG_CLUSTER');
 const {passwordHash}=await import('../../persistent-auth-20261202/backend/crypto.js');const password='FICTITIOUS auth modules passphrase 2026!';const encoded=await passwordHash(password);await require('./full-case.cjs').run({pool,dir,encoded,password,sub:(name,fn)=>t.test(name,{timeout:60000},fn)});
 }finally{await pool.end();}
});
