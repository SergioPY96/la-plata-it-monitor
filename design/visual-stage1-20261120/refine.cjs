const fs=require('fs'),path=require('path');const root=path.resolve(__dirname,'../..');
const file=path.join(root,'frontend/js/branch-cameras.js');let js=fs.readFileSync(file,'utf8');
js=js.replace('cell.append(metadata);','const details=document.createElement(\'details\');details.dataset.channelDetails=cell.parentElement.dataset.recorder+\':\'+cell.parentElement.dataset.cameraNumber;const summary=document.createElement(\'summary\');summary.textContent=\'Evidencia técnica del canal\';details.append(summary,metadata);cell.append(details);');
js=js.replace("row.dataset.cameraNumber=String(camera.number);", "row.dataset.cameraNumber=String(camera.number);row.dataset.recorder=String(device.id);");
fs.writeFileSync(file,js);
