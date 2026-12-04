const fs=require('node:fs'),zlib=require('node:zlib');const source=fs.readFileSync(__dirname+'/audit-readonly.py'),b=zlib.gzipSync(source).toString('base64');
const command="stty -echo\npython3 - <<'PY'\nimport base64,gzip\nb=(\n"+b.match(/.{1,900}/g).map(s=>"'"+s+"'").join('\n')+"\n)\nexec(compile(gzip.decompress(base64.b64decode(b)),'read-only-channel-audit','exec'))\nPY\n";
console.log(JSON.stringify(command));
