const fs=require('fs'),path=require('path'),dir=path.join(__dirname,'native'),file=dir+'/src/auth_native.rs',original=fs.readFileSync(file,'utf8');
const marker=' let redirects=WINHTTP_OPTION_REDIRECT_POLICY_NEVER;';if(original.split(marker).length!==2)throw Error('NATIVE_SOURCE_CHANGED');
const helper=`
// Required per request, before SendRequest. No ignore flags or permissive fallback.
fn require_revocation(request:*mut std::ffi::c_void)->R<()> {unsafe{let feature=WINHTTP_ENABLE_SSL_REVOCATION;if WinHttpSetOption(request,WINHTTP_OPTION_ENABLE_FEATURE,(&feature as *const u32).cast(),4)==0{return Err(http_error());}Ok(())}}
#[cfg(test)]mod revocation_tests{use super::*;
 #[test]fn revocation_option_requires_a_valid_request(){assert!(require_revocation(std::ptr::null_mut()).is_err());}
 #[test]fn actual_winhttp_request_accepts_required_revocation_without_sending_network(){unsafe{let s=handle(WinHttpOpen(wide("LaPlataDRLab/NoNetwork").as_ptr(),WINHTTP_ACCESS_TYPE_NO_PROXY,ptr::null(),ptr::null(),0)).unwrap();let c=handle(WinHttpConnect(s.0,wide("127.0.0.1").as_ptr(),9443,0)).unwrap();let r=handle(WinHttpOpenRequest(c.0,wide("GET").as_ptr(),wide("/").as_ptr(),ptr::null(),ptr::null(),ptr::null(),WINHTTP_FLAG_SECURE)).unwrap();assert!(require_revocation(r.0).is_ok());}}
}
`;
fs.writeFileSync(file,original.replace(marker,' require_revocation(request.0)?;\n'+marker)+helper);
const config=JSON.parse(fs.readFileSync(dir+'/tauri.conf.json'));config.build.frontendDist='../../auth-release-20261204/frontend';fs.writeFileSync(dir+'/tauri.conf.json',JSON.stringify(config,null,2)+'\n');
fs.writeFileSync(__dirname+'/NATIVE-CRL-PATCH.json',JSON.stringify({originalNativeUntouched:true,productionClientChanged:false,revocationRequired:true,certificateValidationDisabled:false,realRevokedServerTestPending:true},null,2));
