const fs=require('fs'),path=require('path'),crypto=require('crypto');
const pins={
  "frontend/index.html": {
    "base": "7b856138c30828149150dd70ac2817971001a89b54681e6ddc584aea59a9ae40",
    "before": "509a3af02d3acbb0b1576d63e5980a7b75f78d591a657ccb98028d67c19a6497",
    "after": "f52a936980e5dc6a0a583e1a5ffed9fee7d7d21ee557e4fcb00a8ffdce9c7988",
    "snapshot": "deployment/linux/dev-reader-review/baseline/frontend__index.html"
  },
  "frontend/js/inventory-app.js": {
    "base": "0e8ed6e5a78d61d3b74e9e41be4dcf2dc99f1122d6aefbaf41468f454b478a05",
    "before": "3523179641c275fdd4418d314324f6ae8f37fea8541351ec035ea7b28b018d08",
    "after": "0a5701ca74ed8fdfa2b255d9f67d6051b7e83ef1920f53a8fd2eb8320e778ada",
    "snapshot": "deployment/linux/dev-reader-review/baseline/frontend__js__inventory-app.js"
  },
  "frontend/js/diagnostics-app.js": {
    "base": "c8e25c6f2175899f48e79df48858d908c283023269c4a9d2f0f61c35e474bd8e",
    "before": "36ce6cdce0c780b87b52a4320feff8bdcbca4d6280a39bf5bcf5f422ea5075c3",
    "after": "7650701c4fc7eaa1f9be42fff8ca9358b336c320f6416edd92e183ac582bcfce",
    "snapshot": "deployment/linux/dev-reader-review/baseline/frontend__js__diagnostics-app.js"
  }
},dependencies=[
  {
    "file": "deployment/linux/dev-cors-review/SOURCE-CHANGES.json",
    "sha256": "366745fe86738c990eea36efe499e34a8858b742f5e7dfc858b7b35986c401f0"
  },
  {
    "file": "backend/scripts/verify-visual-dev-revision.cjs",
    "sha256": "7045cd2f21aaad5520d4d3fda301f378c5c7f4ea818152f73da63bdfb86c4f76"
  },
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
  },
  {
    "file": "frontend/js/admin-native.js",
    "sha256": "77388cba99f11432b2b879d243bd7468c27e8607c41e07bcd8871114f53f0c59"
  },
  {
    "file": "frontend/js/alerts-app.js",
    "sha256": "691a9d069dad29f49245142d08d0f5a450bef19bb5ddb98d05878f5c97e7374f"
  },
  {
    "file": "frontend/js/api.js",
    "sha256": "39d851a14f7b03b13d7742f2bfce8a84d7ef1cf6b4d8dc88bf1093d56543ad7e"
  },
  {
    "file": "frontend/js/app.js",
    "sha256": "a5598f5974e322f101546a102d2748d7cc9e323273cfabb0f3222fc79624779a"
  },
  {
    "file": "frontend/js/backend-config.js",
    "sha256": "d64258b561ad775a142b4253e7f33a3dd58d7d0cfb1d66b0c00d825b6f53252d"
  },
  {
    "file": "frontend/js/branch-cameras.js",
    "sha256": "abee349ce232f46354e4313dd8ca46b310a7154e38498c4b66f7b87cbf6067bb"
  },
  {
    "file": "frontend/js/channel-metadata.js",
    "sha256": "113a0c2bc9d9e58e6c31ea9d96fc06e4942188dfa26452cd1b581c72a2215847"
  },
  {
    "file": "frontend/js/clock-presentation.js",
    "sha256": "eaca8577965dbb27e8d4167d5314a7ae7fa7eb11009a857421b5655ef450b249"
  },
  {
    "file": "frontend/js/dashboard-app.js",
    "sha256": "5c3dab612bb665718e1c14d9e5554e3ca1a85b30cfb625f3104da5bbe4adaaa9"
  },
  {
    "file": "frontend/js/desktop-app.js",
    "sha256": "55dbaa1ee35917aa815fc508860fc135c0a7757646176d4ae46f40c8569448c5"
  },
  {
    "file": "frontend/js/device-views.js",
    "sha256": "b239fdd5ba3ca99cd0ecb3018d7372cb68f6f6fbafbf50a8d0ec728027438e7e"
  },
  {
    "file": "frontend/js/discovery-app.js",
    "sha256": "58beeffa5f0f19329275f9780248b58232808e67b703aca62704068e024fb41e"
  },
  {
    "file": "frontend/js/dvr-inventory.js",
    "sha256": "69dfdde6c75bb911bf6993659812f834e4e4a14e9a6098fb73082e03ec16a69d"
  },
  {
    "file": "frontend/js/dvr-targets.js",
    "sha256": "571ad764ac72d13f90bd8b7b315d5277c12baff3f49adf1799c75761d6cd9c39"
  },
  {
    "file": "frontend/js/global-interval-app.js",
    "sha256": "ee4b11a3642a57f982269fba4ab976aadb15ff39b677dd42c9b77c48970255de"
  },
  {
    "file": "frontend/js/incident-cards.js",
    "sha256": "8110cbc1669d3bb4c61e3ac273c6f1fc38da78a5083f1d541ece8e36ec2c2dd7"
  },
  {
    "file": "frontend/js/incidents-app.js",
    "sha256": "6290d662d85fc54f7534adfeeb471003e07d153913f8b1ba81f60f4d49819f07"
  },
  {
    "file": "frontend/js/inventory-api.js",
    "sha256": "8a18dc1fe36c57554ea69b662dd30a93fca1b37f5e301d83995ef347560f0b13"
  },
  {
    "file": "frontend/js/monitoring-app.js",
    "sha256": "3e0f64094471153a07a82db9e49299c804050aa67f050cbac86eecdd647b593e"
  },
  {
    "file": "frontend/js/monitoring-presentation.js",
    "sha256": "4256959c39784452196c0a74b5ecc82b11f326cb079ab124b81d76a5c8df4757"
  },
  {
    "file": "frontend/js/notifications-app.js",
    "sha256": "4163b0525cf22420e5608c6035063687076f3d3f0735e166dcc841e821c46e2b"
  },
  {
    "file": "frontend/js/observation-presentation.js",
    "sha256": "8cc7d6aa74e761b3a853a19a9222d415b1a475bc1ea48b91851818b3ebdd3b7b"
  },
  {
    "file": "frontend/js/reader-native.js",
    "sha256": "7f58c261b112928d2bcd68604cc0585735e9e76260af8dfdbae5eccbb7146dfd"
  },
  {
    "file": "frontend/js/recording-monitoring-app.js",
    "sha256": "d99b58a2eb1b68664edcaa16318b3c8b577ee586cf25d6e1f03973cea2cddc2b"
  },
  {
    "file": "frontend/js/recordings-app.js",
    "sha256": "dc225284aa678fa08778e51b049e9fd655a956b15f4314a067bf7f92e34dd3de"
  },
  {
    "file": "frontend/js/recordings-presentation.js",
    "sha256": "fb99f8d6a7eb4832ed300c2c28792ac363fe4f9de44ceb5f123ff47e29c11670"
  },
  {
    "file": "frontend/js/recordings-report.js",
    "sha256": "433bb461375673b3ca6fa6d1e4e5d8d8bc5e4382ed585db749c7dc85590a30c0"
  },
  {
    "file": "frontend/js/runtime-policy.js",
    "sha256": "94aa75f54a8db945494d486fe77bf36a957faee74dd0633c2c7f72a5a0b14495"
  },
  {
    "file": "frontend/js/technical-directory.js",
    "sha256": "bb27d9d0fe395092b0bf3a17de773345aa6b6da7d5d7ac1501c957dc308fd2b7"
  },
  {
    "file": "frontend/js/view-continuity.js",
    "sha256": "0dccdb66f808158d4aa5847ad2f80d681f805ec4926a7e77258ebd352256ecf0"
  },
  {
    "file": "frontend/css/clock.css",
    "sha256": "f8d704388ee28c4dcdeeceec91b4039e95997ee28845222cf8d37759827e88dc"
  },
  {
    "file": "frontend/css/dashboard.css",
    "sha256": "b25faf329d5507e0654454b6dde0c4de1fba3e84bf40363fb6da5c206575954c"
  },
  {
    "file": "frontend/css/styles.css",
    "sha256": "e27e4a3581f4edb701f37d29a36d495e334d258a538aa7f9e389db47e68293b5"
  },
  {
    "file": "frontend/css/visual-stage1.css",
    "sha256": "5d0c53722748ed933cbac90102013d7e0a47039a4891b3a8f182ff457c863926"
  },
  {
    "file": "desktop/src-tauri/src/main.rs",
    "sha256": "31215d29e2b5e3200248d4c034f1134eb8127dc683cd2de9fc68ab78686f1dbd"
  },
  {
    "file": "desktop/src-tauri/src/admin_auth.rs",
    "sha256": "4e10874dde797d7b4b9fb9c0029fdcc49c0b56f6cee96b8c150afd723434b116"
  },
  {
    "file": "desktop/src-tauri/src/runtime-policy.js",
    "sha256": "dd2f42ff2f7f8decece5b388cc155c21d1959da8525387016ac16bcb3f38e8ad"
  },
  {
    "file": "desktop/src-tauri/tauri.dev.json",
    "sha256": "23095214e59c02c54f83acfde106c60f316606a3cd93bf83ac6348647a71f8d0"
  },
  {
    "file": "desktop-preview/src-tauri/src/reader.rs",
    "sha256": "10242a13f9d59090f1013b3f62c9ef871c6f4ea489ff2324267d23db236f5dac"
  }
],reviewPath="deployment/linux/dev-reader-review/SOURCE-CHANGES.json",reviewSha256="5d5d0144c98fa0f4ae5d39c053f8ffef30ab8a2d837dec334ad435d73048f90c";
function approved(root,base){if(require('./verify-phase11-succession.cjs').approved(root,base,'client'))return true;const p=pins[base.file];if(!p||base.sha256!==p.base)return false;try{const h=f=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex');if(h(reviewPath)!==reviewSha256)return false;const r=JSON.parse(fs.readFileSync(path.join(root,reviewPath)));return r.scope==='client_dev_reader_review'&&r.authorization==='RESOLVE_DEV_READER_BLOCKERS_20261123'&&r.backendDeploymentApproved===false&&r.productionClientChanged===false&&r.intervalsChanged===false&&r.incidentsChanged===false&&r.migrations.length===0&&h(base.file)===p.after&&h(p.snapshot)===p.before&&dependencies.every(d=>h(d.file)===d.sha256);}catch{return false;}}
const succession=require('./verify-phase11-succession.cjs').reviews.client;
// Test/export consumers must copy the complete independently reviewed closure.
// Legacy pins and approvals above remain unchanged and still reject tampering.
const currentFile=path.resolve(__dirname,'../..',succession.file);
const current=fs.existsSync(currentFile)?JSON.parse(fs.readFileSync(currentFile,'utf8')):{predecessors:[],snapshots:[],files:[]};
module.exports={approved,pins,legacyDependencies:dependencies,dependencies:[...dependencies,{file:succession.file,sha256:succession.sha256},...current.predecessors,...current.snapshots,...current.files],reviewPath,reviewSha256};
