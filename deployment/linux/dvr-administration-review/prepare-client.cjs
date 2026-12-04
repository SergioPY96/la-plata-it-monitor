const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../../..'),stage=path.join(__dirname,'client-release'),dest=path.join(stage,'frontend');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
if(fs.existsSync(stage))throw Error('Client delivery already exists');fs.mkdirSync(stage);
fs.cpSync(path.join(root,'frontend'),dest,{recursive:true,filter:p=>!path.basename(p).startsWith('.env')&&path.basename(p)!=='global-interval-app.js'});
const index=path.join(dest,'index.html'),inventory=path.join(dest,'js/inventory-app.js');let html=fs.readFileSync(index,'utf8'),js=fs.readFileSync(inventory,'utf8');
const match=html.match(/<section id="global-interval-panel"[\s\S]*?<\/section>/);if(!match)throw Error('Pending global panel not identified');html=html.replace(match[0],'');
for(const expression of [/^import \{initializeGlobalInterval\}.*\r?\n/m,/^  const globalInterval=initializeGlobalInterval.*\r?\n/m,/^    globalInterval\.setContext.*\r?\n/m]){if(!expression.test(js))throw Error('Pending global controller not identified');js=js.replace(expression,'');}
js=js.replace('globalInterval.destroy();','');if(/globalInterval|initializeGlobalInterval/.test(js)||html.includes('global-interval-panel'))throw Error('Incomplete delivery scope');
fs.writeFileSync(index,html);fs.writeFileSync(inventory,js);
// A Windows drive path can deserialize as an external URL in Tauri. Use a
// relative directory so the frontend is embedded in the production executable.
const frontendDist=path.relative(path.join(root,'desktop/src-tauri'),dest).replaceAll('\\','/');
const config=path.join(stage,'tauri.delivery.json');fs.writeFileSync(config,JSON.stringify({build:{frontendDist}},null,2)+'\n');
let test=fs.readFileSync(path.join(root,'desktop/test/dvr-inventory-e2e.test.js'),'utf8');const origin="new URL('../../frontend/',import.meta.url)";if(!test.includes(origin))throw Error('Missing isolated UI path');test=test.replace(origin,"new URL('../../deployment/linux/dvr-administration-review/client-release/frontend/',import.meta.url)").replace('Edge + isolated PostgreSQL:','Edge release + isolated PostgreSQL:');fs.writeFileSync(path.join(root,'desktop/test/dvr-inventory-delivery-e2e.test.js'),test);
const files=[];function visit(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())visit(file);else files.push({file:path.relative(stage,file).replaceAll('\\','/'),sha256:hash(fs.readFileSync(file))});}}visit(dest);
fs.writeFileSync(path.join(stage,'SOURCES.json'),JSON.stringify({scope:'DVR administration only',pendingGlobalPanelExcluded:true,files},null,2)+'\n');
console.log(JSON.stringify({frontendFiles:files.length,pendingGlobalPanelExcluded:true,config}));
