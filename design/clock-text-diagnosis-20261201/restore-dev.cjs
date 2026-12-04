// Restart the ordinary readonly Dev launcher after closing the instrumented Dev window.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawn}=require('node:child_process');
const root=path.resolve(__dirname,'../..'),log=fs.openSync(path.join(__dirname,'ordinary-dev.log'),'a'),env={...process.env,PATH:path.join(os.homedir(),'.cargo/bin')+path.delimiter+process.env.PATH};
delete env.WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS;
const child=spawn(process.execPath,[path.join(root,'desktop/scripts/dev-readonly.cjs'),'--no-watch'],{cwd:path.join(root,'desktop'),stdio:['ignore',log,log],windowsHide:true,detached:true,env});fs.closeSync(log);child.unref();fs.writeFileSync(path.join(__dirname,'ORDINARY-DEV.json'),JSON.stringify({at:new Date().toISOString(),launcherPid:child.pid,origin:'http://127.0.0.1:1430',debuggingEnabled:false},null,2));
