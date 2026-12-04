import express from 'express';import {createRestoreVerifier,restoreMiddleware} from './controller.mjs';
// Integrate after r11 configure(), and retain this wrapper on code rollback.
// Reads stored PostgreSQL metadata through the same application pool; no new pool,
// scheduler, device operation or cached successful authorization.
export function wrapRestoreRuntime(dependencies,{readFence,readAnchors}){
 if(typeof dependencies?.createApp!=='function'||typeof readFence!=='function'||typeof readAnchors!=='function')throw Error('RESTORE_RUNTIME_CONTEXT_REQUIRED');let verifier;
 return {...dependencies,async securityCheck(){await dependencies.securityCheck();if(verifier)await verifier.verifyOnline();},createApp(options){
  if(!options?.database)throw Error('EXISTING_POOL_REQUIRED');verifier=createRestoreVerifier({pool:options.database,readFence,readAnchors});
  const original=dependencies.createApp(options);if(!original||typeof original!=='function')throw Error('SYNCHRONOUS_APPLICATION_REQUIRED');const app=express();app.disable('x-powered-by');app.use('/api',restoreMiddleware(verifier));app.use(original);Object.assign(app.locals,original.locals);return app;
 }};
}
