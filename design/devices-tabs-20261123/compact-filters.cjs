const fs=require('fs'),{JSDOM}=require('../../desktop/node_modules/jsdom'),path=require('path');const file=path.resolve(__dirname,'../../frontend/index.html'),dom=new JSDOM(fs.readFileSync(file,'utf8')),d=dom.window.document;
for(const id of ['dvr-inventory-presence','dvr-inventory-issue','dvr-inventory-state']){const control=d.getElementById(id),label=d.querySelector('label[for="'+id+'"]'),wrapper=d.createElement('div');wrapper.className='device-filter';control.before(wrapper);wrapper.append(label,control);}
fs.writeFileSync(file,dom.serialize());
