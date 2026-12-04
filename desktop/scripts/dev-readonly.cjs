const net=require('node:net'),path=require('node:path'),{spawn}=require('node:child_process');
const origin='http://127.0.0.1:1430',config=path.resolve(__dirname,'../src-tauri/tauri.dev.json');
const probe=net.createServer();probe.once('error',()=>{console.error('El puerto 1430 está ocupado. Cierre la otra ejecución Dev; no se utilizará otro origen.');process.exitCode=1;});
probe.listen(1430,'127.0.0.1',()=>probe.close(()=>{
 const args=process.argv.slice(2);if(args.some(x=>/^(--port|--host|--config|-c|--release|-r|--features|-f)(=|$)/.test(x))){console.error('El origen, la identidad y el modo Dev no pueden cambiarse mediante argumentos.');process.exitCode=1;return;}
 console.log('DEV solo lectura · '+origin+' · perfil com.laplata.itmonitor.dev · sin autorización DPAPI de producción');
 const env={...process.env,TAURI_CLI_HOST:'127.0.0.1',TAURI_CLI_PORT:'1430'};delete env.TAURI_CONFIG;delete env.TAURI_DEV_SERVER_URL;delete env.TAURI_DEV_HOST;
 const cli=require.resolve('@tauri-apps/cli/tauri.js');const child=spawn(process.execPath,[cli,'dev','--port','1430','--config',config,...args],{stdio:'inherit',env});
 child.on('error',()=>{process.exitCode=1;});child.on('exit',code=>{process.exitCode=code??1;});
}));
