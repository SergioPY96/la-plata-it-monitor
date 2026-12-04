#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod auth_native;
use std::sync::Mutex;use tauri::Manager;
struct NativeState(Mutex<Option<auth_native::Engine>>);
fn allowed(identifier:&str,label:&str,url:&str,dev:bool)->bool{!dev&&["com.laplata.itmonitor","com.laplata.itmonitor.authcandidate"].contains(&identifier)&&label=="main"&&["tauri://localhost/","http://tauri.localhost/"].iter().any(|p|url.starts_with(p))}
#[tauri::command]
async fn persistent_auth(app:tauri::AppHandle,window:tauri::WebviewWindow,state:tauri::State<'_,NativeState>,action:String,body:Option<serde_json::Value>)->Result<serde_json::Value,String>{
 let url=window.url().map_err(|_|"INVALID_CONTEXT")?;if !allowed(&app.config().identifier,window.label(),url.as_str(),tauri::is_dev()){return Err("DEVELOPMENT_READ_ONLY".into());}
 let body=body.unwrap_or(serde_json::json!({}));if serde_json::to_vec(&body).map_err(|_|"INVALID_REQUEST")?.len()>32768{return Err("REQUEST_LIMIT".into());}
 let folder=app.path().app_local_data_dir().map_err(|_|"LOCAL_STORAGE_UNAVAILABLE")?.join("administration-v2");let mut guard=state.0.lock().map_err(|_|"AUTH_BUSY")?;if guard.is_none(){*guard=Some(auth_native::Engine::new(folder)?);}guard.as_mut().unwrap().dispatch(&action,body)
}
fn main(){let development=tauri::is_dev();let script=";Object.defineProperty(window,'__LA_PLATA_DEV__',{value:__IS_DEV__,writable:false,configurable:false});Object.defineProperty(window,'__LA_PLATA_AUTH_LAB__',{value:false,writable:false,configurable:false});Object.defineProperty(window,'__LA_PLATA_PERSISTENT_AUTH__',{value:__PERSISTENT__,writable:false,configurable:false});".replace("__IS_DEV__",if development{"true"}else{"false"}).replace("__PERSISTENT__",if development{"false"}else{"true"});
 tauri::Builder::default().manage(NativeState(Mutex::new(None))).append_invoke_initialization_script(script).invoke_handler(tauri::generate_handler![persistent_auth]).run(tauri::generate_context!()).expect("candidate application unavailable");}
#[cfg(test)]mod tests{use super::*;#[test]fn embedded_release_context_only(){assert!(allowed("com.laplata.itmonitor.authcandidate","main","http://tauri.localhost/",false));assert!(!allowed("com.laplata.itmonitor","main","http://127.0.0.1:1430/",true));assert!(!allowed("com.laplata.itmonitor.dev","main","tauri://localhost/",false));assert!(!allowed("com.laplata.itmonitor","main","http://tauri.localhost.evil/",false));}}
