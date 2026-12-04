#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use std::{io::{BufRead,BufReader,Write},process::{Child,ChildStdin,ChildStdout,Command,Stdio},sync::Mutex};
use std::os::windows::process::CommandExt;
use tauri::Manager;
use serde_json::Value;
struct Host{child:Child,input:ChildStdin,output:BufReader<ChildStdout>}
fn allowed_context(identifier:&str,url:&str,label:&str)->bool{identifier=="com.laplata.itmonitor.authdev"&&label=="main"&&url.starts_with("http://127.0.0.1:1430/")}
impl Drop for Host{fn drop(&mut self){let _=self.child.kill();let _=self.child.wait();}}
#[tauri::command]
fn auth_lab(window:tauri::WebviewWindow,state:tauri::State<Mutex<Host>>,action:String,body:Option<Value>)->Result<Value,String>{
 let url=window.url().map_err(|_|"INVALID_CONTEXT")?;
 if !allowed_context(&window.app_handle().config().identifier,url.as_str(),window.label()){return Err("INVALID_CONTEXT".into());}
 if !["status","restore","refresh_access","login","logout","viewer","recover","config","api_request"].contains(&action.as_str()){return Err("ACTION_DENIED".into());}
 let q=serde_json::to_vec(&serde_json::json!({"action":action,"body":body.unwrap_or(serde_json::json!({}))})).map_err(|_|"INVALID_REQUEST")?;
 if q.len()>32768{return Err("REQUEST_LIMIT".into());}
 let mut host=state.lock().map_err(|_|"AUTH_BUSY")?;host.input.write_all(&q).map_err(|_|"AUTH_UNAVAILABLE")?;host.input.write_all(b"\n").map_err(|_|"AUTH_UNAVAILABLE")?;host.input.flush().map_err(|_|"AUTH_UNAVAILABLE")?;
 let mut line=String::new();host.output.read_line(&mut line).map_err(|_|"AUTH_UNAVAILABLE")?;if line.len()>2097152{return Err("RESPONSE_LIMIT".into());}let result:Value=serde_json::from_str(&line).map_err(|_|"AUTH_UNAVAILABLE")?;
 if result["ok"]==true{Ok(result["result"].clone())}else{Err(result["category"].as_str().unwrap_or("AUTH_UNAVAILABLE").into())}
}
#[cfg(test)]mod tests{use super::*;#[test]fn only_exact_auth_dev_origin(){assert!(allowed_context("com.laplata.itmonitor.authdev","http://127.0.0.1:1430/","main"));for u in ["http://localhost:1430/","http://127.0.0.1:1431/","https://10.0.111.140:9443/","http://127.0.0.1:1430.evil/","http://u@127.0.0.1:1430/"]{assert!(!allowed_context("com.laplata.itmonitor.authdev",u,"main"));}assert!(!allowed_context("com.laplata.itmonitor","http://127.0.0.1:1430/","main"));}}
pub fn run(){
 if !tauri::is_dev()||!cfg!(debug_assertions){panic!("Development laboratory only");}
 let node=std::env::var_os("AUTH_LAB_NODE").expect("local lab node required");let script=std::env::var_os("AUTH_LAB_HOST").expect("local lab host required");let config=std::env::var_os("AUTH_LAB_RUNTIME").expect("local runtime required");
 let mut child=Command::new(node).arg(script).arg(config).creation_flags(0x08000000).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().expect("local host unavailable");
 let input=child.stdin.take().unwrap();let output=BufReader::new(child.stdout.take().unwrap());
 let policy=include_str!("runtime-policy.js").replace("__NATIVE_DEVELOPMENT__","false")+";Object.defineProperty(window, '__LA_PLATA_AUTH_LAB__', {value:true,writable:false,configurable:false});";
 // Administration exists only inside this loopback-only lab. The real Dev profile is unchanged.
 tauri::Builder::default().append_invoke_initialization_script(policy).setup(|app|{if app.config().identifier!="com.laplata.itmonitor.authdev"{return Err("Invalid laboratory identity".into());}Ok(())}).manage(Mutex::new(Host{child,input,output})).invoke_handler(tauri::generate_handler![auth_lab]).run(tauri::generate_context!()).expect("auth lab failed");
}
