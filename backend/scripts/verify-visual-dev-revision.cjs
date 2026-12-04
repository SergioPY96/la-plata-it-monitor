const fs=require('fs'),path=require('path'),crypto=require('crypto');
const pins={
  "frontend/index.html": {
    "base": "7b856138c30828149150dd70ac2817971001a89b54681e6ddc584aea59a9ae40",
    "before": "7399f5765974c70de60cc6aa1bc7ff4e0e06f0c793730dbfc4c2f6e9445b5ba5",
    "after": "509a3af02d3acbb0b1576d63e5980a7b75f78d591a657ccb98028d67c19a6497",
    "snapshot": "design/visual-stage1-20261120/rollback/frontend/index.html"
  },
  "frontend/js/inventory-app.js": {
    "base": "0e8ed6e5a78d61d3b74e9e41be4dcf2dc99f1122d6aefbaf41468f454b478a05",
    "before": "013bac447c5ada4f5a69cfc445074c844e763248d9b6af60672517782e4f9d7e",
    "after": "3523179641c275fdd4418d314324f6ae8f37fea8541351ec035ea7b28b018d08",
    "snapshot": "design/visual-stage1-20261120/rollback/frontend/js/inventory-app.js"
  }
};
const dependencies=[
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
  },
  {
    "file": "deployment/linux/global-interval-review/baseline/inventory-app.js",
    "sha256": "f30d5a66a94a213fdc3568f7823b43bce66710d1f9ca97e093fc29efe4ca4d40"
  },
  {
    "file": "deployment/linux/alerts-autoload-review/SOURCE-CHANGES.json",
    "sha256": "fc8a838f15100c977b02c4b3189459e6131fe980e3447e372fba4712f92e0dd7"
  },
  {
    "file": "deployment/linux/production-6531/SOURCE-CHANGES.json",
    "sha256": "71947631f7b3fd7bff54b9ed5553246e2f9e2e75c54d7f387bc2eed875a9466a"
  },
  {
    "file": "backend/scripts/verify-dvr-administration-revision.cjs",
    "sha256": "042d1f0bd3196b57a042379dfd0b1d7f103ab5d5670ab3d7bfd1f65bf78514b7"
  },
  {
    "file": "deployment/linux/dvr-administration-review/SOURCE-CHANGES.json",
    "sha256": "6b8ab46090adffdbba8e0969c8c8d485620c9e84ce2476abf46401b1e432d855"
  },
  {
    "file": "deployment/linux/dvr-administration-review/baseline/index.html",
    "sha256": "d4354b26826552b26aa4369e9c0c4a351153266652bab452d6d1032fd16d8401"
  },
  {
    "file": "backend/scripts/verify-clock-local-revision.cjs",
    "sha256": "f14b8991b4cecb0327755259eddf339cb1676c97633e966872538737efa7e136"
  },
  {
    "file": "deployment/linux/clock-local-review/SOURCE-CHANGES.json",
    "sha256": "b0d79bd6cb213f4a5a16a7ede84bdf70ead8e6e491c671253f10b6faebd653c7"
  }
];
const reviewPath="deployment/linux/dev-cors-review/SOURCE-CHANGES.json",reviewSha256="366745fe86738c990eea36efe499e34a8858b742f5e7dfc858b7b35986c401f0";
function approved(root,base){const p=pins[base.file];if(!p||base.sha256!==p.base)return false;try{const h=f=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex');if(h(reviewPath)!==reviewSha256)return false;const r=JSON.parse(fs.readFileSync(path.join(root,reviewPath),'utf8'));return r.scope==='client_visual_and_dev_readonly'&&r.authorization==='FINALIZE_DEV_CORS_20261120'&&r.backendDeploymentApproved===false&&r.intervalsChanged===false&&r.incidentsChanged===false&&Array.isArray(r.migrations)&&r.migrations.length===0&&h(base.file)===p.after&&h(p.snapshot)===p.before&&dependencies.every(d=>h(d.file)===d.sha256);}catch{return false;}}
module.exports={approved,pins,dependencies,reviewPath,reviewSha256};
