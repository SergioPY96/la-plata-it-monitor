// Reuse the real 014 restrictions. Do not edit the original migration/function.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../../..'),file='database/migrations/014_dvr_target_onboarding.sql',source=fs.readFileSync(path.join(root,file),'utf8');
const legacy=source.slice(source.indexOf('CREATE FUNCTION request_device_target('),source.indexOf('\nDO $$ BEGIN'));
let fn=legacy;
fn=fn.replace('request_device_target(p_session_hash text','request_device_target_persistent(p_session_token text').replace('p_ca text)','p_ca text,p_proof text)');
const from=fn.indexOf(" IF p_session_hash !~"),to=fn.indexOf(" IF p_action NOT IN");
fn=fn.slice(0,from)+` IF p_session_token !~ '^lpaccess_[A-Za-z0-9_-]{43}$' OR p_issuer_hash !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'authorization_invalid' USING ERRCODE='42501';END IF;
 SELECT g.id INTO actor FROM monitor_auth.sessions s JOIN monitor_auth.grants g ON g.id=s.grant_id JOIN monitor_auth.accounts a ON a.username=g.username CROSS JOIN monitor_auth.target_binding b
 WHERE s.token_hash=encode(sha256(convert_to(p_session_token,'UTF8')),'hex') AND s.kind='admin' AND s.expires_at>now() AND g.revoked_at IS NULL AND a.enabled AND a.revision=g.account_revision AND g.server_id=b.server_id AND b.issuer_hash=p_issuer_hash
 FOR SHARE OF a,g,s;
 IF actor IS NULL THEN RAISE EXCEPTION 'authorization_expired' USING ERRCODE='42501'; END IF;
`+fn.slice(to);
fn=fn.replaceAll('actor_authorization_id','actor_grant_id').replaceAll('p_session_hash',"encode(sha256(convert_to(p_session_token,'UTF8')),'hex')");
// SQL NULL-safe ownership is essential when legacy and persistent rows coexist.
fn=fn.replace('previous.actor_grant_id<>actor','previous.actor_grant_id IS DISTINCT FROM actor');
const point=fn.indexOf(' SELECT * INTO target FROM device_target_permissions');
fn=fn.slice(0,point)+` IF p_proof !~ '^lpproof_[A-Za-z0-9_-]{43}$' THEN RAISE EXCEPTION 'critical_proof_required' USING ERRCODE='42501';END IF;
 UPDATE monitor_auth.proofs SET used_at=now() WHERE token_hash=encode(sha256(convert_to(p_proof,'UTF8')),'hex') AND grant_id=actor AND action='target_authorization' AND used_at IS NULL AND expires_at>now()
 AND payload_hash=encode(sha256(convert_to(replace(jsonb_build_array(p_action,p_branch,host(p_ip),p_port,p_protocol,p_protection,p_ca)::text,' ',''),'UTF8')),'hex');
 IF NOT FOUND THEN RAISE EXCEPTION 'critical_proof_rejected' USING ERRCODE='42501';END IF;
`+fn.slice(point);
const prefix=`-- Local candidate: requires the original twenty migrations and monitor_auth schema.
DO $$ BEGIN IF current_database()<>'laplata_auth_modules' OR inet_server_addr()<>'127.0.0.1'::inet THEN RAISE EXCEPTION 'LAB_DATABASE_REQUIRED';END IF;END $$;
CREATE TABLE monitor_auth.target_binding(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),server_id text NOT NULL,issuer_hash text NOT NULL);
ALTER TABLE public.device_target_requests ALTER COLUMN actor_authorization_id DROP NOT NULL;
ALTER TABLE public.device_target_requests ADD COLUMN actor_grant_id uuid REFERENCES monitor_auth.grants(id);
ALTER TABLE public.device_target_requests ADD CONSTRAINT target_actor_exactly_one CHECK((actor_authorization_id IS NOT NULL)<>(actor_grant_id IS NOT NULL));
ALTER TABLE public.device_target_audit ADD COLUMN actor_grant_id uuid REFERENCES monitor_auth.grants(id);
`;
const suffix=`
ALTER FUNCTION public.request_device_target(text,text,uuid,text,integer,inet,integer,text,text,text) SET search_path=public,pg_catalog;
ALTER FUNCTION public.request_device_target_persistent(text,text,uuid,text,integer,inet,integer,text,text,text,text) SET search_path=pg_catalog,public,pg_temp;
REVOKE ALL ON FUNCTION public.request_device_target_persistent(text,text,uuid,text,integer,inet,integer,text,text,text,text) FROM PUBLIC;
CREATE FUNCTION monitor_auth.target_actor_valid(p_request_id uuid,p_issuer text) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT 1 FROM public.device_target_requests r WHERE r.id=p_request_id AND r.issuer_hash=p_issuer AND
 ((r.actor_authorization_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.admin_sessions s JOIN public.admin_authorizations a ON a.id=s.authorization_id WHERE s.token_hash=r.actor_session_hash AND s.authorization_id=r.actor_authorization_id AND s.expires_at>now() AND a.expires_at>now() AND a.revoked_at IS NULL AND a.issuer_hash=r.issuer_hash)) OR
 (r.actor_grant_id IS NOT NULL AND EXISTS(SELECT 1 FROM monitor_auth.sessions s JOIN monitor_auth.grants g ON g.id=s.grant_id JOIN monitor_auth.accounts a ON a.username=g.username CROSS JOIN monitor_auth.target_binding b WHERE s.token_hash=r.actor_session_hash AND s.grant_id=r.actor_grant_id AND s.kind='admin' AND s.expires_at>now() AND g.revoked_at IS NULL AND a.enabled AND a.revision=g.account_revision AND b.server_id=g.server_id AND b.issuer_hash=r.issuer_hash))));
$$;
REVOKE ALL ON FUNCTION monitor_auth.target_actor_valid(uuid,text) FROM PUBLIC;
`;
// New actors make the old actor column nullable. Preserve the old entry point,
// but close its existing NULL comparison ambiguity for mixed-actor idempotency.
const hardenedLegacy=legacy.replace('CREATE FUNCTION','CREATE OR REPLACE FUNCTION').replace('previous.actor_authorization_id<>actor','previous.actor_authorization_id IS DISTINCT FROM actor');
fs.writeFileSync(path.join(__dirname,'target-auth.sql'),prefix+hardenedLegacy+fn+suffix);
fs.writeFileSync(path.join(__dirname,'TARGET-SOURCE.json'),JSON.stringify({original:file,sha256:crypto.createHash('sha256').update(source).digest('hex'),legacyFunctionChanged:'NULL-safe actor comparison only; original search_path restored',newFunctionSearchPath:'pg_catalog,public,pg_temp',originalRulesRetained:['target_input','branch','advisory_lock','idempotency','64_pending','6_per_minute','branch_conflict','revision','superseding','revoke_disables','audit'],productionApproved:false},null,2)+'\n');
