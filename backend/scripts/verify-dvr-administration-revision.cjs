const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const PINS={
  "frontend/index.html": {
    "base": "7b856138c30828149150dd70ac2817971001a89b54681e6ddc584aea59a9ae40",
    "before": "d4354b26826552b26aa4369e9c0c4a351153266652bab452d6d1032fd16d8401",
    "after": "c64092dbb5aaf9c8673d0974647b9aedaaa1fadf5741df0b40f6326a0d9f6ce7",
    "snapshot": "index.html",
    "dependencies": [
      {
        "file": "deployment/linux/global-interval-review/SOURCE-CHANGES.json",
        "sha256": "ad22a35c9e50ad290d60a246ab040600adf86934b07eb847ea1ca2a572f9c033"
      },
      {
        "file": "backend/scripts/verify-global-interval-revision.cjs",
        "sha256": "457890bc8374769bef7c21457891b567425df73bffa212f73faf727b6125c2d5"
      },
      {
        "file": "deployment/linux/global-interval-review/baseline/index.html",
        "sha256": "0b42713cd6e3d4e135632810df1cd57bc91b52d7758e03b7990b4474ca447a8c"
      },
      {
        "file": "deployment/linux/camera-recording-review/SOURCE-CHANGES.json",
        "sha256": "a9f7436f36a206b58a3d366b3e2739380decee255651a5e101f39acb698b5043"
      }
    ]
  },
  "frontend/js/inventory-app.js": {
    "base": "0e8ed6e5a78d61d3b74e9e41be4dcf2dc99f1122d6aefbaf41468f454b478a05",
    "before": "ba5eab17b4de2c83f17493a1cb75a00f63546c9752c4d7129a5004341254d3b6",
    "after": "013bac447c5ada4f5a69cfc445074c844e763248d9b6af60672517782e4f9d7e",
    "snapshot": "inventory-app.js",
    "dependencies": [
      {
        "file": "deployment/linux/global-interval-review/SOURCE-CHANGES.json",
        "sha256": "ad22a35c9e50ad290d60a246ab040600adf86934b07eb847ea1ca2a572f9c033"
      },
      {
        "file": "backend/scripts/verify-global-interval-revision.cjs",
        "sha256": "457890bc8374769bef7c21457891b567425df73bffa212f73faf727b6125c2d5"
      },
      {
        "file": "deployment/linux/global-interval-review/baseline/inventory-app.js",
        "sha256": "f30d5a66a94a213fdc3568f7823b43bce66710d1f9ca97e093fc29efe4ca4d40"
      },
      {
        "file": "deployment/linux/alerts-autoload-review/SOURCE-CHANGES.json",
        "sha256": "fc8a838f15100c977b02c4b3189459e6131fe980e3447e372fba4712f92e0dd7"
      }
    ]
  },
  "backend/src/routes/inventory.js": {
    "base": "c58b7b10201416190119d449034cf2a2ded092e6be7d9db63f3f8a3cc4c2962e",
    "before": "df8047022a9d30c55406943db071e1fb96d4117ffda67638816880875da4be90",
    "after": "1f58e48e0a10ca1048db95cae9e8fe453133c425497c81904e62e638c04446eb",
    "snapshot": "inventory.js",
    "dependencies": [
      {
        "file": "deployment/linux/production-6531/SOURCE-CHANGES.json",
        "sha256": "71947631f7b3fd7bff54b9ed5553246e2f9e2e75c54d7f387bc2eed875a9466a"
      }
    ]
  }
};
function approved(root,base){if(require('./verify-clock-local-revision.cjs').approved(root,base))return true;const p=PINS[base.file];if(!p||base.sha256!==p.base)return false;try{const h=file=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex'),review=JSON.parse(fs.readFileSync(path.join(root,'deployment/linux/dvr-administration-review/SOURCE-CHANGES.json')));return review.scope==='dvr_inventory_read_only'&&review.authorization==='DVR_ADMINISTRATION_2026_11_13'&&review.deployed===false&&review.intervalsChanged===false&&Array.isArray(review.migrations)&&review.migrations.length===0&&review.files.some(r=>r.file===base.file&&r.baseSha256===p.base&&r.previousSha256===p.before&&r.sha256===p.after)&&p.dependencies.every(d=>h(d.file)===d.sha256)&&h('deployment/linux/dvr-administration-review/baseline/'+p.snapshot)===p.before&&h(base.file)===p.after;}catch{return false;}}
module.exports={approved,pins:PINS};
