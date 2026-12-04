// Counts physical HTTP exchanges when the transport reports them. No paths,
// payloads, credentials or error strings are retained. Missing instrumentation
// stays unknown, rather than inventing a successful network observation.
export function requestTrace(){
  let calls=0,requests=0,responses=0,authenticated=false;
  return {
    onRequest(){requests++;},
    async call(transport,method,...args){calls++;const reply=await transport[method](...args);responses++;if(reply?.authenticated===true)authenticated=true;return reply;},
    details(){return {real_device_query:requests>0||responses>0?true:calls?null:false,request_count:requests||(!calls?0:null),logical_request_count:calls,authenticated_response:authenticated};}
  };
}
