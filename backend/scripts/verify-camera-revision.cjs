const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const PINS={
  "frontend/index.html": {
    "base": "7b856138c30828149150dd70ac2817971001a89b54681e6ddc584aea59a9ae40",
    "before": "dda05be0948c6ea91b95beace9397f4a83b314d660ff4bb7daa7eaf731af0034",
    "after": "0b42713cd6e3d4e135632810df1cd57bc91b52d7758e03b7990b4474ca447a8c",
    "prior": "deployment/linux/alert-cards-review/SOURCE-CHANGES.json",
    "authorization": "ALERT_CARDS_2026_11_12",
    "snapshot": "index.html"
  },
  "frontend/js/inventory-app.js": {
    "base": "0e8ed6e5a78d61d3b74e9e41be4dcf2dc99f1122d6aefbaf41468f454b478a05",
    "before": "9957ac5879ead60727338c1ee724effeed0dce6a8dc956efb2fc56ed435ee7cc",
    "after": "2b4c53b425fd57843b79ec90abd50fcdb73cef45027435c1ad929542ef526369",
    "prior": "deployment/linux/production-6534/SOURCE-CHANGES.json",
    "authorization": "ETAPA_6.5.34",
    "snapshot": "inventory-app.js"
  }
};
function approved(project,baseline){const p=PINS[baseline.file];if(!p||baseline.sha256!==p.base)return false;try{const prior=JSON.parse(fs.readFileSync(path.join(project,p.prior))),review=JSON.parse(fs.readFileSync(path.join(project,'deployment/linux/camera-recording-review/SOURCE-CHANGES.json'))),hash=f=>crypto.createHash('sha256').update(fs.readFileSync(path.join(project,f))).digest('hex');return prior.authorization===p.authorization&&prior.files.some(f=>f.file===baseline.file&&f.baseSha256===p.base&&f.sha256===p.before)&&review.scope==='independent_camera_observations'&&review.authorization==='CAMERA_SIGNAL_RECORDING_2026_11_12'&&review.files.some(f=>f.file===baseline.file&&f.baseSha256===p.base&&f.previousSha256===p.before&&f.sha256===p.after)&&hash('deployment/linux/camera-recording-review/baseline/'+p.snapshot)===p.before&&hash(baseline.file)===p.after;}catch{return false;}}
module.exports={approved};
