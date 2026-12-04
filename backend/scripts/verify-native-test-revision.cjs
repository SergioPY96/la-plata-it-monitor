// A reviewed test-only revision; never authorizes a runtime or policy change.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const FILE='backend/test/monitoring-65.integration.test.js';
const BASE='755a2c7b79e0f228c7886cb83df2a81600faa9542795b0fa8a92c153e269db2a';
const BEFORE='14cbf03ed3898ad5c75b2769e181a70c411a28ade09492570eeeb9d14c375572';
const AFTER='2a499ba86546e981b9350b16d03680f2bf92bc9d4acd61f8e6e47d98fa37ca27';
function approved(project,baseline){
 if(baseline.file!==FILE||baseline.sha256!==BASE)return false;
 const location=path.join(project,'deployment/linux/production-6542-r5/TEST-CHANGES.json');if(!fs.existsSync(location))return false;
 const change=JSON.parse(fs.readFileSync(location)),prior=JSON.parse(fs.readFileSync(path.join(project,'deployment/linux/production-6541/SOURCE-CHANGES.json')));
 return change.file===FILE&&change.beforeSha256===BEFORE&&change.afterSha256===AFTER&&prior.stage==='6.5.41'&&prior.authorization==='HDD_EVENT_MONITORING_2026-11-10'&&prior.files.some(f=>f.file===FILE&&f.baseSha256===BASE&&f.sha256===BEFORE)&&createHash('sha256').update(fs.readFileSync(path.join(project,FILE))).digest('hex')===AFTER;
}
module.exports={approved};
