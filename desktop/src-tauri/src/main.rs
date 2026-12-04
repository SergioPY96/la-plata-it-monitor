#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(any(not(feature="auth-lab"),test))]
mod admin_auth;
#[cfg(any(not(feature="auth-lab"),test))]
#[path = "../../../desktop-preview/src-tauri/src/reader.rs"]
mod reader;

#[cfg(not(feature = "auth-lab"))]
fn main() {
    // Cliente de presentacion: no inicia servicios, procesos ni monitoreo.
    // El modo no procede de localStorage ni de configuracion editable del cliente.
    // custom-protocol mantiene produccion incluso con "tauri build --debug".
    let development = tauri::is_dev() && cfg!(debug_assertions);
    // Archivo compartido con la regresion: include_str! tambien lo registra en Cargo.
    // El separador inicial evita depender del ultimo token del script IPC.
    let policy_script = include_str!("runtime-policy.js")
        .replace("__NATIVE_DEVELOPMENT__", if development { "true" } else { "false" })+";Object.defineProperty(window, '__LA_PLATA_AUTH_LAB__', {value:false,writable:false,configurable:false});";
    eprintln!("La Plata IT Monitor: politica nativa inicializada; desarrollo={development}");
    tauri::Builder::default()
        .append_invoke_initialization_script(policy_script)
        .invoke_handler(tauri::generate_handler![admin_auth::admin_restore,admin_auth::admin_enroll,admin_auth::admin_revoke,admin_auth::admin_status,reader::reader_status,reader::reader_get])
        .run(tauri::generate_context!())
        .expect("No se pudo iniciar La Plata IT Monitor");
}

#[cfg(all(feature="auth-lab",target_os="windows"))]
mod persistent_lab;
#[cfg(all(feature="auth-lab",target_os="windows"))]
fn main(){persistent_lab::run();}
#[cfg(all(feature="auth-lab",not(target_os="windows")))]
fn main(){panic!("Windows laboratory only");}
