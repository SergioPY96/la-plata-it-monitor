(async()=>{const result={origin:location.origin,nativeAvailable:typeof globalThis.__TAURI_INTERNALS__?.invoke==='function',development:globalThis.__LA_PLATA_DEV__,gets:[],dpapiDecryptionAttempted:false,adminSessionRequested:false};
 // Invalid origin is rejected BEFORE folder(), bound() and DPAPI access.
 try{await __TAURI_INTERNALS__.invoke('admin_restore',{server:'http://invalid.example'});result.safeInvoke='unexpected_success';}catch(error){result.safeInvoke=typeof error==='string'?error:error?.message||'non_string_error';}
 for(const path of ['/api/health','/api/inventory/access']){try{const r=await fetch('https://10.0.111.140:9443'+path,{method:'GET',credentials:'omit',cache:'no-store',redirect:'error'});result.gets.push({path,status:r.status});}catch(e){result.gets.push({path,status:0,error:e.name});}}
 document.getElementById('result').textContent=JSON.stringify(result,null,2);globalThis.safeDiagnosis=result;
})();
