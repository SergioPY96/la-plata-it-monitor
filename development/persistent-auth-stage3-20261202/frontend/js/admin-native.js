import {invoke} from './lab-bridge.js';
// Opaque UI handle: never a server credential. Only the native host has access tokens.
export function createNativeAdmin(){return {available:true,restore:async()=>{const s=await invoke('refresh_access');return s.authenticated?{available:true,session_token:'lpsession_'+crypto.randomUUID().replaceAll('-','').padEnd(43,'x'),expires_at:new Date(Date.now()+600000).toISOString()}: {available:false};},enroll:async()=>{throw Error('LOGIN_REQUIRED');},revoke:()=>invoke('logout')};}
export const nativeAdminMessage=e=>'No se pudo validar la sesión administrativa: '+(e?.message||String(e))+'. Las escrituras permanecen bloqueadas.';
