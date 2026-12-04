import pathlib,time,json,subprocess,gzip,base64,hashlib
root=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/channel-evidence-validation')
end=time.monotonic()+8*3600
while time.monotonic()<end:
    if (root/'CAPTURE-FINAL.json').exists():break
    status=subprocess.run(['systemctl','is-active','laplata-channel-evidence-20261119.service'],capture_output=True,text=True,timeout=5).stdout.strip()
    if status in ['failed','inactive'] and (root/'CAPTURE.json').exists():break
    time.sleep(30)
payload={}
for name in ['NATIVE.json','APPLIED.json','CAPTURE.json','CAPTURE-FINAL.json']:
    if (root/name).exists():payload[name]=json.loads((root/name).read_text())
data=gzip.compress(json.dumps(payload).encode());encoded=base64.b64encode(data).decode()
print('EVIDENCE_FINAL_BEGIN',flush=True)
for i in range(0,len(encoded),64):print('DATA:'+encoded[i:i+64],flush=True)
print('EVIDENCE_FINAL_SHA256='+hashlib.sha256(data).hexdigest(),flush=True)
print('EVIDENCE_FINAL_END',flush=True)
