// Deliberately LAB ONLY. No production endpoint, database argument or env override.
import fs from 'node:fs';import {createRequire} from 'node:module';import {createHash} from 'node:crypto';
import {createLabPeerPool} from './peer-pool.mjs';import {createFenceStore} from './fence-store.mjs';import {createRestoreController} from './controller.mjs';
import {createCmsDelivery} from '../auth-production-20261204/backend/cms-delivery.js';
const require=createRequire(import.meta.url),C=require('/opt/la-plata-it-monitor-pilot/candidates/auth-release-r1/protected-context.cjs'),base='/var/lib/laplata-auth-dr-material',directory='/var/lib/laplata-auth-dr-fence-lab';
const read=p=>{C.secure(p);if(fs.statSync(p).size>32768)throw Error('FIXTURE_METADATA_LIMIT');return JSON.parse(fs.readFileSync(p));};
export async function openAdapter(){C.native();if(read('/opt/la-plata-it-monitor-pilot/candidates/auth-release-r1/SCOPE.json').environment!=='isolated_lab'||require('os').hostname()!=='monitor-phase11-lab'||fs.readFileSync('/sys/class/dmi/id/sys_vendor','utf8').trim()!=='QEMU')throw Error('LAB_ONLY');C.guard();
 const pool=await createLabPeerPool(),policy=read('/opt/laplata-auth-dr-lab/development/auth-production-20261204/MIGRATION-POLICY.json'),certificate=fs.readFileSync(base+'/recovery.pem'),recipientSha256=createHash('sha256').update(new (require('crypto').X509Certificate)(certificate).raw).digest('hex'),delivery=createCmsDelivery({certificate,expectedRecipientSha256:recipientSha256});
 const service='laplata-auth-dr-startup-lab.service',inspect=()=>C.run('/usr/bin/systemctl',['show',service,'-p','ActiveState','--value']);
 const verifyContext=async phase=>{C.installed();C.guard();if(phase==='initial-enrollment')throw Error('ENROLLMENT_NOT_AVAILABLE_IN_RECOVERY_CLI');if(phase==='offline'&&!['inactive','failed'].includes(inspect()))throw Error('RESTORE_INGRESS_ACTIVE');if(fs.existsSync(base+'/fixture-web.pid'))throw Error('TEST_HTTP_STILL_ACTIVE');};
 const verifyLedger=async c=>{const r=(await c.query('SELECT name,trim(checksum) checksum FROM schema_migrations ORDER BY name')).rows;if(JSON.stringify(r)!==JSON.stringify([...policy.baseline,{name:policy.name,checksum:policy.sha256}]))throw Error('EXACT_021_REQUIRED');};
 const controller=createRestoreController({pool,store:createFenceStore(directory),verifyContext,stopIngress:async()=>{C.run('/usr/bin/systemctl',['stop',service]);},readAnchors:async()=>read(base+'/anchors.json'),delivery,verifyLedger});
 return {controller,close:()=>pool.end(),backupSha256:()=>C.hash(base+'/historical.dump.cms'),readPhase:()=>read(directory+'/fence.json').phase,stop:()=>C.run('/usr/bin/systemctl',['stop',service])};
}
