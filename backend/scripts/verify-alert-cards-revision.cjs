// Reviewed UI revision: exact source bytes, original baseline and prior chain.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const PINS={
 'frontend/index.html':{base:'7b856138c30828149150dd70ac2817971001a89b54681e6ddc584aea59a9ae40',before:'d49fdf009e7cfc9902cc9e5f9590304dc0f30f761b04c060251fecd0ffa8d9ed',after:'dda05be0948c6ea91b95beace9397f4a83b314d660ff4bb7daa7eaf731af0034',prior:'deployment/linux/clock-five-minute-review/SOURCE-CHANGES.json',authorization:'CLOCK_ONLY_5_MINUTES_2026_11_11'},
 'desktop/test/replacement-e2e.test.js':{base:'eb3bc968df090c6bd90a7064f29788751a88a13d45910d29f62c1c5780eeddfe',before:'1294b48a166e10e9c40d73ef70bda329dd54fe87cbca641cadc0ca83df571c73',after:'14c22eff158bf41788b90f4c969f35d4499bca61763742b9bdfdf7f5ea7c5fb2',prior:'deployment/linux/production-6541/SOURCE-CHANGES.json',authorization:'HDD_EVENT_MONITORING_2026-11-10'}
};
function approved(project,baseline){
 const pin=PINS[baseline.file];if(!pin||baseline.sha256!==pin.base)return false;
 const file=path.join(project,baseline.file),record=path.join(project,'deployment/linux/alert-cards-review/SOURCE-CHANGES.json'),prior=path.join(project,pin.prior);if(![file,record,prior].every(p=>fs.existsSync(p)))return false;
 const change=JSON.parse(fs.readFileSync(record)),previous=JSON.parse(fs.readFileSync(prior));
 return change.scope==='alert_cards_ui_only'&&change.authorization==='ALERT_CARDS_2026_11_12'&&change.backendChanged===false&&previous.authorization===pin.authorization&&previous.files.some(r=>r.file===baseline.file&&r.baseSha256===pin.base&&r.sha256===pin.before)&&change.files.some(r=>r.file===baseline.file&&r.baseSha256===pin.base&&r.previousSha256===pin.before&&r.sha256===pin.after)&&createHash('sha256').update(fs.readFileSync(file)).digest('hex')===pin.after;
}
module.exports={approved};
