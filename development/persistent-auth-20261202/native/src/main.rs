// Isolated Windows DPAPI adapter for local tests. Never reads production/Dev profiles.
use serde_json::{Value,json};
use std::{fs,io::{self,Read,Write},path::{Path,PathBuf},ptr};
use std::os::windows::fs::{MetadataExt,OpenOptionsExt};
use windows_sys::Win32::{Foundation::*,Security::{*,Authorization::*,Cryptography::*},System::Threading::*,Storage::FileSystem::*};
struct Secret(Vec<u8>);
impl Drop for Secret {fn drop(&mut self){for b in &mut self.0{unsafe{ptr::write_volatile(b,0)}}}}
fn wide(s:&str)->Vec<u16>{s.encode_utf16().chain(Some(0)).collect()}
fn dpapi(data:&[u8],protect:bool)->Result<Secret,&'static str>{unsafe{
 let input=CRYPT_INTEGER_BLOB{cbData:data.len() as u32,pbData:data.as_ptr() as *mut u8};let mut out:CRYPT_INTEGER_BLOB=std::mem::zeroed();
 let ok=if protect{CryptProtectData(&input,ptr::null(),ptr::null(),ptr::null(),ptr::null(),CRYPTPROTECT_UI_FORBIDDEN,&mut out)}else{CryptUnprotectData(&input,ptr::null_mut(),ptr::null(),ptr::null(),ptr::null(),CRYPTPROTECT_UI_FORBIDDEN,&mut out)};
 if ok==0{return Err("DPAPI_REJECTED");}let value=std::slice::from_raw_parts(out.pbData,out.cbData as usize).to_vec();for i in 0..out.cbData as usize{ptr::write_volatile(out.pbData.add(i),0);}LocalFree(out.pbData.cast());Ok(Secret(value))
}}
fn safe(path:&Path)->Result<(),&'static str>{for p in path.ancestors(){match fs::symlink_metadata(p){Ok(m)=>{if m.file_type().is_symlink()||m.file_attributes()&FILE_ATTRIBUTE_REPARSE_POINT!=0{return Err("REPARSE_PATH_DENIED");}},Err(e)if e.kind()==io::ErrorKind::NotFound=>{},Err(_)=>return Err("STORAGE_UNAVAILABLE")}}Ok(())}
fn secure_dir(path:&Path)->Result<(),&'static str>{safe(path)?;fs::create_dir_all(path).map_err(|_|"STORAGE_UNAVAILABLE")?;unsafe{
 let mut token=ptr::null_mut();if OpenProcessToken(GetCurrentProcess(),TOKEN_QUERY,&mut token)==0{return Err("ACL_UNAVAILABLE");}let mut length=0;GetTokenInformation(token,TokenUser,ptr::null_mut(),0,&mut length);let mut data=vec![0u8;length as usize];let ok=GetTokenInformation(token,TokenUser,data.as_mut_ptr().cast(),length,&mut length);CloseHandle(token);if ok==0{return Err("ACL_UNAVAILABLE");}
 let user=ptr::read_unaligned(data.as_ptr() as *const TOKEN_USER);let mut sid=ptr::null_mut();if ConvertSidToStringSidW(user.User.Sid,&mut sid)==0{return Err("ACL_UNAVAILABLE");}let mut count=0;while *sid.add(count)!=0{count+=1;}let text=String::from_utf16_lossy(std::slice::from_raw_parts(sid,count));LocalFree(sid.cast());let sddl=wide(&format!("D:P(A;OICI;FA;;;SY)(A;OICI;FA;;;{})",text));let mut desc=ptr::null_mut();if ConvertStringSecurityDescriptorToSecurityDescriptorW(sddl.as_ptr(),1,&mut desc,ptr::null_mut())==0{return Err("ACL_UNAVAILABLE");}let ok=SetFileSecurityW(wide(&path.to_string_lossy()).as_ptr(),DACL_SECURITY_INFORMATION|PROTECTED_DACL_SECURITY_INFORMATION,desc);LocalFree(desc);if ok==0{return Err("ACL_UNAVAILABLE");}
 }Ok(())}
fn folder(profile:&str)->Result<PathBuf,&'static str>{if profile.is_empty()||profile.len()>64||!profile.bytes().all(|b|b.is_ascii_alphanumeric()||b==b'-'){return Err("INVALID_LAB_PROFILE");}let base=PathBuf::from(std::env::var_os("LOCALAPPDATA").ok_or("LOCALAPPDATA_REQUIRED")?).join("LaPlataMonitorLabs").join("persistent-auth-20261202");secure_dir(&base)?;let p=base.join(profile);secure_dir(&p)?;Ok(p)}
fn validate(v:&Value)->Result<(),&'static str>{
 let o=v.as_object().ok_or("INVALID_VAULT")?;if o.keys().any(|k|!["version","server","clientId","refresh_token","pending","ack","logout"].contains(&k.as_str())){return Err("SECRET_FIELD_DENIED");}
 let u=url::Url::parse(v["server"].as_str().ok_or("INVALID_SERVER")?).map_err(|_|"INVALID_SERVER")?;
 if u.scheme()!="https"||u.host_str()!=Some("127.0.0.1")||u.path()!="/"||!u.username().is_empty()||u.password().is_some()||u.query().is_some()||u.fragment().is_some(){return Err("LAB_HTTPS_ONLY");}
 let r=v["refresh_token"].as_str().ok_or("INVALID_REFRESH")?;if !r.starts_with("lprefresh_")||r.len()!=53||!r[10..].bytes().all(|b|b.is_ascii_alphanumeric()||b==b'_'||b==b'-'){return Err("INVALID_REFRESH");}
 if v["version"]!=1||v["clientId"].as_str().map_or(true,|s|s.len()!=36)||!v["logout"].is_boolean(){return Err("INVALID_VAULT");}Ok(())
}
fn run()->Result<Value,&'static str>{
 let mut raw=Secret(Vec::new());io::stdin().take(32769).read_to_end(&mut raw.0).map_err(|_|"INPUT_UNAVAILABLE")?;if raw.0.len()>32768{return Err("INPUT_LIMIT");}let input:Value=serde_json::from_slice(&raw.0).map_err(|_|"INVALID_INPUT")?;
 let dir=folder(input["profile"].as_str().ok_or("INVALID_PROFILE")?)?;let file=dir.join("session.dpapi");let lock=dir.join("vault.lock");safe(&lock)?;
 let _lock=fs::OpenOptions::new().create(true).read(true).write(true).share_mode(0).open(lock).map_err(|_|"VAULT_BUSY")?;
 match input["action"].as_str(){
  Some("write")=>{validate(&input["value"])?;let plain=Secret(serde_json::to_vec(&input["value"]).map_err(|_|"INVALID_INPUT")?);let enc=dpapi(&plain.0,true)?;let next=dir.join("session.next");safe(&next)?;safe(&file)?;
   {let mut f=fs::OpenOptions::new().create(true).truncate(true).write(true).share_mode(0).open(&next).map_err(|_|"STORAGE_UNAVAILABLE")?;f.write_all(&enc.0).map_err(|_|"STORAGE_UNAVAILABLE")?;f.sync_all().map_err(|_|"STORAGE_UNAVAILABLE")?;}
   if std::env::var("LAPLATA_LAB_CRASH_BEFORE_RENAME").as_deref()==Ok("1"){std::process::exit(74);}
   unsafe{if MoveFileExW(wide(&next.to_string_lossy()).as_ptr(),wide(&file.to_string_lossy()).as_ptr(),MOVEFILE_REPLACE_EXISTING|MOVEFILE_WRITE_THROUGH)==0{return Err("ATOMIC_REPLACE_FAILED");}}Ok(json!({"saved":true}))
  },
  Some("read")=>{if !file.exists(){return Ok(Value::Null);}safe(&file)?;let m=fs::metadata(&file).map_err(|_|"STORAGE_UNAVAILABLE")?;if m.len()>32768{return Err("VAULT_LIMIT");}let enc=Secret(fs::read(&file).map_err(|_|"STORAGE_UNAVAILABLE")?);let raw=dpapi(&enc.0,false)?;let value:Value=serde_json::from_slice(&raw.0).map_err(|_|"INVALID_VAULT")?;validate(&value)?;Ok(value)},
  Some("clear")=>{for f in [&file,&dir.join("session.next")]{safe(f)?;if f.exists(){fs::remove_file(f).map_err(|_|"STORAGE_UNAVAILABLE")?;}}Ok(json!({"cleared":true}))},
  _=>Err("ACTION_DENIED")
 }
}
fn main(){match run(){Ok(v)=>println!("{}",v),Err(e)=>{eprintln!("{}",json!({"category":e}));std::process::exit(1);}}}
