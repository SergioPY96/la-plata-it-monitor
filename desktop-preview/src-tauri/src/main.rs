#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod reader;
fn main(){tauri::Builder::default().invoke_handler(tauri::generate_handler![reader::reader_status,reader::reader_get]).run(tauri::generate_context!()).expect("No se pudo iniciar PRUEBAS");}
