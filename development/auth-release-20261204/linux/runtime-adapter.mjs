import fs from 'node:fs';import {createHash} from 'node:crypto';import {createRequire} from 'node:module';
import {createAuthenticatedApplication} from '../../auth-production-20261204/backend/application.js';
import {createCmsDelivery} from '../../auth-production-20261204/backend/cms-delivery.js';import {clientAdmission} from '../../auth-production-20261204/backend/admission.js';
import {createAuthMaintenance} from './auth-maintenance.mjs';
const digest=b=>createHash('sha256').update(b).digest('hex'),privateDir='/etc/la-plata-it-monitor-pilot/private/';
function file(name,expected){const p=privateDir+name,s=fs.lstatSync(p);if(!s.isFile()||s.isSymbolicLink()||s.uid!==0||(s.mode&0o137)||s.size>32768)throw Error('auth_private_permissions');const b=fs.readFileSync(p);if(digest(b)!==expected)throw Error('auth_private_integrity');return b;}
export async function configure(dependencies){
 const root=new URL('../../../',import.meta.url),pins=JSON.parse(fs.readFileSync(new URL('persistent-config-pins.json',root))),config=JSON.parse(file('persistent-auth.json',pins.configuration)),wrap=file('persistent-wrap.key',pins.wrappingKey),recipient=file('recovery-recipient.pem',pins.recipient),clientCa=file('persistent-client-ca.pem',pins.clientCa);
 if(wrap.length!==32)throw Error('wrap_key_required');const requestClient=clientAdmission(config.clients),delivery=createCmsDelivery({certificate:recipient,expectedRecipientSha256:config.recipientSha256}),require=createRequire(import.meta.url),tls=dependencies.getTlsOptions,maintenance=createAuthMaintenance();
 return {...dependencies,securityCheck:async()=>{await dependencies.securityCheck();maintenance.tick();},getTlsOptions:()=>{const old=tls();if(!old)throw Error('https_required');return {...old,ca:clientCa,requestCert:true,rejectUnauthorized:false};},createApp(options){
  if(!options?.database||!options.inventoryAdmin||!options.targetAuthorizationService||!options.monitoringService)throw Error('protected_entry_injection_required');
  const {database,inventoryAdmin,diagnosticService,targetAuthorizationService,...services}=options;maintenance.bind(database);
  const {app}=createAuthenticatedApplication({database,authPool:database,server:config.serverId,wrappingKey:wrap,dummyPasswordHash:config.dummyPasswordHash,recoveryDelivery:delivery,issuerHash:inventoryAdmin.issuerHash,legacy:inventoryAdmin,trustedClient:requestClient,allowedOrigins:dependencies.allowedOrigins,
   targetAuthority:async()=>{const v=await targetAuthorizationService.list({limit:1});return {ca_choices:v.policy.ca_choices,default_protection:v.policy.default_protection,automatic_onboarding:v.policy.automatic_onboarding};},
   targetSecurityCheck:async()=>require('/opt/la-plata-it-monitor-pilot/tools/production-6518/profile/guard.cjs').attestation('la-plata-it-monitor-pilot.service'),diagnosticService,services});return app;
 }};
}
