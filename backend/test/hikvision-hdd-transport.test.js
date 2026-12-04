import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createIsapiTransport,PATHS} from '../src/adapters/recorders/hikvision/transport.js';

test('logSearch is a bounded POST to the fixed Hikvision path; GET and oversized bodies are rejected',async()=>{
 let observed;const server=http.createServer((request,response)=>{const chunks=[];request.on('data',chunk=>chunks.push(chunk));request.on('end',()=>{observed={method:request.method,url:request.url,body:Buffer.concat(chunks).toString('utf8')};response.writeHead(200,{'Content-Type':'application/xml'});response.end('<CMSearchResult/>');});});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const transport=createIsapiTransport({protocol:'http',ip:'127.0.0.1',port:server.address().port},{username:'fixture',password:'fixture'});
  const body='<CMSearchDescription><maxResults>100</maxResults></CMSearchDescription>';
  await transport.searchLogs(body);assert.deepEqual(observed,{method:'POST',url:PATHS.logSearch,body});
  await assert.rejects(()=>transport.get(PATHS.logSearch),error=>error.category==='configuration');
  await assert.rejects(()=>transport.searchLogs('x'.repeat(8193)),error=>error.category==='configuration');
 }finally{await new Promise(resolve=>server.close(resolve));}
});
