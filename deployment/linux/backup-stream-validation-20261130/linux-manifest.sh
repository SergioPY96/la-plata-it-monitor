set -eu
test "$(hostname)" = monitor-phase11-lab
sudo node -e 'const fs=require("fs"),r="/opt/la-plata-it-monitor-pilot",d=JSON.parse(fs.readFileSync(r+"/deployment.json"));console.log(JSON.stringify(JSON.parse(fs.readFileSync(r+"/manifests/"+d.id+".json")).files.filter(x=>x.file.startsWith("linux/"))));'
