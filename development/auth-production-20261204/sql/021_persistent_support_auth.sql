-- Candidate 020 -> 021. Not approved for operational installation.
-- STAGED LAB SCHEMA ONLY. Not an approved production migration.
-- Additive; no changes to monitoring, inventory, legacy grants or device credentials.
CREATE SCHEMA monitor_auth;
CREATE TABLE monitor_auth.accounts (
 username text PRIMARY KEY CHECK (username ~ '^[a-z0-9][a-z0-9._-]{2,63}$'),
 password_hash text NOT NULL, revision bigint NOT NULL DEFAULT 1,
 enabled boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE monitor_auth.grants (
 id uuid PRIMARY KEY, username text NOT NULL REFERENCES monitor_auth.accounts,
 client_id uuid NOT NULL, server_id text NOT NULL, refresh_hash text UNIQUE NOT NULL,
 previous_hash text, pending_id uuid, pending_response jsonb, last_ack_id uuid,
 account_revision bigint NOT NULL, revoked_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((pending_id IS NULL AND pending_response IS NULL AND previous_hash IS NULL) OR
        (pending_id IS NOT NULL AND pending_response IS NOT NULL AND previous_hash IS NOT NULL))
);
CREATE INDEX grants_account ON monitor_auth.grants(username);
CREATE TABLE monitor_auth.used_refresh (
 token_hash text PRIMARY KEY, grant_id uuid NOT NULL REFERENCES monitor_auth.grants ON DELETE CASCADE
);
CREATE TABLE monitor_auth.sessions (
 token_hash text PRIMARY KEY, kind text NOT NULL CHECK(kind IN ('viewer','admin')),
 grant_id uuid REFERENCES monitor_auth.grants ON DELETE CASCADE, client_id uuid NOT NULL,
 expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((kind='admin')=(grant_id IS NOT NULL))
);
CREATE INDEX sessions_expiry ON monitor_auth.sessions(expires_at);
CREATE TABLE monitor_auth.recovery (
 token_hash text PRIMARY KEY, username text NOT NULL REFERENCES monitor_auth.accounts,
 used_at timestamptz
);
CREATE TABLE monitor_auth.proofs (
 token_hash text PRIMARY KEY, grant_id uuid NOT NULL REFERENCES monitor_auth.grants,
 action text NOT NULL, payload_hash text NOT NULL, expires_at timestamptz NOT NULL, used_at timestamptz
);
CREATE TABLE monitor_auth.audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(),
 event text NOT NULL, grant_id uuid, username text, client_id uuid
);
CREATE TABLE monitor_auth.rate_limits (
 key_hash text PRIMARY KEY, attempts integer NOT NULL, window_start timestamptz NOT NULL
);
-- Password/refresh/reset secrets and HTTP bodies must never be written to audit.

-- Local candidate: requires the original twenty migrations and monitor_auth schema.
CREATE TABLE monitor_auth.target_binding(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),server_id text NOT NULL,issuer_hash text NOT NULL);
ALTER TABLE public.device_target_requests ALTER COLUMN actor_authorization_id DROP NOT NULL;
ALTER TABLE public.device_target_requests ADD COLUMN actor_grant_id uuid REFERENCES monitor_auth.grants(id);
ALTER TABLE public.device_target_requests ADD CONSTRAINT target_actor_exactly_one CHECK((actor_authorization_id IS NOT NULL)<>(actor_grant_id IS NOT NULL));
ALTER TABLE public.device_target_audit ADD COLUMN actor_grant_id uuid REFERENCES monitor_auth.grants(id);
CREATE OR REPLACE FUNCTION request_device_target(p_session_hash text,p_issuer_hash text,p_request_id uuid,p_action text,p_branch integer,p_ip inet,p_port integer,p_protocol text,p_protection text,p_ca text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE actor uuid; branch_key bigint; previous device_target_requests%ROWTYPE; target device_target_permissions%ROWTYPE; body jsonb;
BEGIN
 IF p_session_hash !~ '^[a-f0-9]{64}$' OR p_issuer_hash !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'authorization_invalid' USING ERRCODE='42501'; END IF;
 SELECT a.id INTO actor FROM admin_sessions s JOIN admin_authorizations a ON a.id=s.authorization_id
 WHERE s.token_hash=p_session_hash AND s.expires_at>now() AND a.expires_at>now() AND a.revoked_at IS NULL AND a.issuer_hash=p_issuer_hash;
 IF actor IS NULL THEN RAISE EXCEPTION 'authorization_expired' USING ERRCODE='42501'; END IF;
 IF p_action NOT IN ('authorize','revoke') OR p_branch NOT BETWEEN 1 AND 65 OR family(p_ip)<>4 OR masklen(p_ip)<>32
 OR p_port NOT BETWEEN 1 AND 65535 OR p_protocol NOT IN ('http','https') OR p_protection NOT IN ('vpn','https')
 OR NOT ((p_protocol='http' AND p_protection='vpn' AND p_ca='system') OR (p_protocol='https' AND p_protection='https' AND p_ca ~ '^[a-z0-9_-]{1,40}$'))
 THEN RAISE EXCEPTION 'target_input_invalid' USING ERRCODE='22023'; END IF;
 SELECT id INTO branch_key FROM branches WHERE number=p_branch;
 IF branch_key IS NULL THEN RAISE EXCEPTION 'branch_missing' USING ERRCODE='22023'; END IF;
 body=jsonb_build_object('action',p_action,'branch_number',p_branch,'ip_address',host(p_ip),'port',p_port,'protocol',p_protocol,'protection',p_protection,'ca_selector',p_ca);
 PERFORM pg_advisory_xact_lock(724168,30);
 SELECT * INTO previous FROM device_target_requests WHERE id=p_request_id;
 IF FOUND THEN
  IF previous.actor_authorization_id IS DISTINCT FROM actor OR previous.payload<>body THEN RAISE EXCEPTION 'request_id_conflict' USING ERRCODE='23505'; END IF;
  RETURN jsonb_build_object('request_id',previous.id,'target_id',previous.target_id,'status',previous.status);
 END IF;
 IF (SELECT count(*) FROM device_target_requests WHERE status='pending')>=64 OR
 (p_action='authorize' AND (SELECT count(*) FROM device_target_requests WHERE actor_authorization_id=actor AND requested_at>now()-interval '1 minute')>=6)
 THEN RAISE EXCEPTION 'authorization_rate_limit' USING ERRCODE='54000'; END IF;
 SELECT * INTO target FROM device_target_permissions WHERE ip_address=p_ip AND port=p_port AND protocol=p_protocol FOR UPDATE;
 IF FOUND AND target.branch_id<>branch_key THEN RAISE EXCEPTION 'target_branch_conflict' USING ERRCODE='23505'; END IF;
 IF FOUND AND target.desired_enabled=target.applied_enabled AND target.revision=target.applied_revision AND target.desired_enabled=(p_action='authorize') AND target.protection=p_protection AND target.ca_selector=p_ca AND target.last_error_code IS NULL THEN
  INSERT INTO device_target_requests(id,target_id,action,target_revision,payload,actor_authorization_id,actor_session_hash,issuer_hash,status,completed_at)
  VALUES(p_request_id,target.id,p_action,target.revision,body,actor,p_session_hash,p_issuer_hash,'applied',now());
  INSERT INTO device_target_audit(target_id,request_id,action,actor_authorization_id) VALUES(target.id,p_request_id,'confirmed_existing_'||p_action,actor);
  RETURN jsonb_build_object('request_id',p_request_id,'target_id',target.id,'status','applied');
 END IF;
 IF NOT FOUND THEN
  IF p_action='revoke' THEN RAISE EXCEPTION 'target_missing' USING ERRCODE='22023'; END IF;
  INSERT INTO device_target_permissions(id,branch_id,ip_address,port,protocol,protection,ca_selector,desired_enabled)
  VALUES(p_request_id,branch_key,p_ip,p_port,p_protocol,p_protection,p_ca,true) RETURNING * INTO target;
 ELSE
  UPDATE device_target_permissions SET desired_enabled=(p_action='authorize'),protection=p_protection,ca_selector=p_ca,
   revision=revision+1,last_error_code=NULL,changed_at=now() WHERE id=target.id RETURNING * INTO target;
 END IF;
 IF p_action='revoke' THEN
  UPDATE devices SET enabled=false WHERE branch_id=branch_key AND ip_address=p_ip AND port=p_port AND protocol=p_protocol AND device_type IN ('dvr','nvr') AND lifecycle_status='active';
  UPDATE device_onboarding SET status='cancelled',last_error_code='authorization_revoked',lease_token=NULL,lease_until=NULL WHERE device_id IN (SELECT id FROM devices WHERE branch_id=branch_key AND ip_address=p_ip AND port=p_port AND protocol=p_protocol AND device_type IN ('dvr','nvr'));
 END IF;
 UPDATE device_target_requests SET status='superseded',completed_at=now() WHERE target_id=target.id AND status='pending';
 INSERT INTO device_target_requests(id,target_id,action,target_revision,payload,actor_authorization_id,actor_session_hash,issuer_hash)
 VALUES(p_request_id,target.id,p_action,target.revision,body,actor,p_session_hash,p_issuer_hash);
 INSERT INTO device_target_audit(target_id,request_id,action,actor_authorization_id) VALUES(target.id,p_request_id,'requested_'||p_action,actor);
 RETURN jsonb_build_object('request_id',p_request_id,'target_id',target.id,'status','pending');
END $$;CREATE FUNCTION request_device_target_persistent(p_session_token text,p_issuer_hash text,p_request_id uuid,p_action text,p_branch integer,p_ip inet,p_port integer,p_protocol text,p_protection text,p_ca text,p_proof text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE actor uuid; branch_key bigint; previous device_target_requests%ROWTYPE; target device_target_permissions%ROWTYPE; body jsonb;
BEGIN
 IF p_session_token !~ '^lpaccess_[A-Za-z0-9_-]{43}$' OR p_issuer_hash !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'authorization_invalid' USING ERRCODE='42501';END IF;
 SELECT g.id INTO actor FROM monitor_auth.sessions s JOIN monitor_auth.grants g ON g.id=s.grant_id JOIN monitor_auth.accounts a ON a.username=g.username CROSS JOIN monitor_auth.target_binding b
 WHERE s.token_hash=encode(sha256(convert_to(p_session_token,'UTF8')),'hex') AND s.kind='admin' AND s.expires_at>now() AND g.revoked_at IS NULL AND a.enabled AND a.revision=g.account_revision AND g.server_id=b.server_id AND b.issuer_hash=p_issuer_hash
 FOR SHARE OF a,g,s;
 IF actor IS NULL THEN RAISE EXCEPTION 'authorization_expired' USING ERRCODE='42501'; END IF;
 IF p_action NOT IN ('authorize','revoke') OR p_branch NOT BETWEEN 1 AND 65 OR family(p_ip)<>4 OR masklen(p_ip)<>32
 OR p_port NOT BETWEEN 1 AND 65535 OR p_protocol NOT IN ('http','https') OR p_protection NOT IN ('vpn','https')
 OR NOT ((p_protocol='http' AND p_protection='vpn' AND p_ca='system') OR (p_protocol='https' AND p_protection='https' AND p_ca ~ '^[a-z0-9_-]{1,40}$'))
 THEN RAISE EXCEPTION 'target_input_invalid' USING ERRCODE='22023'; END IF;
 SELECT id INTO branch_key FROM branches WHERE number=p_branch;
 IF branch_key IS NULL THEN RAISE EXCEPTION 'branch_missing' USING ERRCODE='22023'; END IF;
 body=jsonb_build_object('action',p_action,'branch_number',p_branch,'ip_address',host(p_ip),'port',p_port,'protocol',p_protocol,'protection',p_protection,'ca_selector',p_ca);
 PERFORM pg_advisory_xact_lock(724168,30);
 SELECT * INTO previous FROM device_target_requests WHERE id=p_request_id;
 IF FOUND THEN
  IF previous.actor_grant_id IS DISTINCT FROM actor OR previous.payload<>body THEN RAISE EXCEPTION 'request_id_conflict' USING ERRCODE='23505'; END IF;
  RETURN jsonb_build_object('request_id',previous.id,'target_id',previous.target_id,'status',previous.status);
 END IF;
 IF (SELECT count(*) FROM device_target_requests WHERE status='pending')>=64 OR
 (p_action='authorize' AND (SELECT count(*) FROM device_target_requests WHERE actor_grant_id=actor AND requested_at>now()-interval '1 minute')>=6)
 THEN RAISE EXCEPTION 'authorization_rate_limit' USING ERRCODE='54000'; END IF;
 IF p_proof !~ '^lpproof_[A-Za-z0-9_-]{43}$' THEN RAISE EXCEPTION 'critical_proof_required' USING ERRCODE='42501';END IF;
 UPDATE monitor_auth.proofs SET used_at=now() WHERE token_hash=encode(sha256(convert_to(p_proof,'UTF8')),'hex') AND grant_id=actor AND action='target_authorization' AND used_at IS NULL AND expires_at>now()
 AND payload_hash=encode(sha256(convert_to(replace(jsonb_build_array(p_action,p_branch,host(p_ip),p_port,p_protocol,p_protection,p_ca)::text,' ',''),'UTF8')),'hex');
 IF NOT FOUND THEN RAISE EXCEPTION 'critical_proof_rejected' USING ERRCODE='42501';END IF;
 SELECT * INTO target FROM device_target_permissions WHERE ip_address=p_ip AND port=p_port AND protocol=p_protocol FOR UPDATE;
 IF FOUND AND target.branch_id<>branch_key THEN RAISE EXCEPTION 'target_branch_conflict' USING ERRCODE='23505'; END IF;
 IF FOUND AND target.desired_enabled=target.applied_enabled AND target.revision=target.applied_revision AND target.desired_enabled=(p_action='authorize') AND target.protection=p_protection AND target.ca_selector=p_ca AND target.last_error_code IS NULL THEN
  INSERT INTO device_target_requests(id,target_id,action,target_revision,payload,actor_grant_id,actor_session_hash,issuer_hash,status,completed_at)
  VALUES(p_request_id,target.id,p_action,target.revision,body,actor,encode(sha256(convert_to(p_session_token,'UTF8')),'hex'),p_issuer_hash,'applied',now());
  INSERT INTO device_target_audit(target_id,request_id,action,actor_grant_id) VALUES(target.id,p_request_id,'confirmed_existing_'||p_action,actor);
  RETURN jsonb_build_object('request_id',p_request_id,'target_id',target.id,'status','applied');
 END IF;
 IF NOT FOUND THEN
  IF p_action='revoke' THEN RAISE EXCEPTION 'target_missing' USING ERRCODE='22023'; END IF;
  INSERT INTO device_target_permissions(id,branch_id,ip_address,port,protocol,protection,ca_selector,desired_enabled)
  VALUES(p_request_id,branch_key,p_ip,p_port,p_protocol,p_protection,p_ca,true) RETURNING * INTO target;
 ELSE
  UPDATE device_target_permissions SET desired_enabled=(p_action='authorize'),protection=p_protection,ca_selector=p_ca,
   revision=revision+1,last_error_code=NULL,changed_at=now() WHERE id=target.id RETURNING * INTO target;
 END IF;
 IF p_action='revoke' THEN
  UPDATE devices SET enabled=false WHERE branch_id=branch_key AND ip_address=p_ip AND port=p_port AND protocol=p_protocol AND device_type IN ('dvr','nvr') AND lifecycle_status='active';
  UPDATE device_onboarding SET status='cancelled',last_error_code='authorization_revoked',lease_token=NULL,lease_until=NULL WHERE device_id IN (SELECT id FROM devices WHERE branch_id=branch_key AND ip_address=p_ip AND port=p_port AND protocol=p_protocol AND device_type IN ('dvr','nvr'));
 END IF;
 UPDATE device_target_requests SET status='superseded',completed_at=now() WHERE target_id=target.id AND status='pending';
 INSERT INTO device_target_requests(id,target_id,action,target_revision,payload,actor_grant_id,actor_session_hash,issuer_hash)
 VALUES(p_request_id,target.id,p_action,target.revision,body,actor,encode(sha256(convert_to(p_session_token,'UTF8')),'hex'),p_issuer_hash);
 INSERT INTO device_target_audit(target_id,request_id,action,actor_grant_id) VALUES(target.id,p_request_id,'requested_'||p_action,actor);
 RETURN jsonb_build_object('request_id',p_request_id,'target_id',target.id,'status','pending');
END $$;
ALTER FUNCTION public.request_device_target(text,text,uuid,text,integer,inet,integer,text,text,text) SET search_path=public,pg_catalog;
ALTER FUNCTION public.request_device_target_persistent(text,text,uuid,text,integer,inet,integer,text,text,text,text) SET search_path=pg_catalog,public,pg_temp;
REVOKE ALL ON FUNCTION public.request_device_target_persistent(text,text,uuid,text,integer,inet,integer,text,text,text,text) FROM PUBLIC;
CREATE FUNCTION monitor_auth.target_actor_valid(p_request_id uuid,p_issuer text) RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT 1 FROM public.device_target_requests r WHERE r.id=p_request_id AND r.issuer_hash=p_issuer AND
 ((r.actor_authorization_id IS NOT NULL AND EXISTS(SELECT 1 FROM public.admin_sessions s JOIN public.admin_authorizations a ON a.id=s.authorization_id WHERE s.token_hash=r.actor_session_hash AND s.authorization_id=r.actor_authorization_id AND s.expires_at>now() AND a.expires_at>now() AND a.revoked_at IS NULL AND a.issuer_hash=r.issuer_hash)) OR
 (r.actor_grant_id IS NOT NULL AND EXISTS(SELECT 1 FROM monitor_auth.sessions s JOIN monitor_auth.grants g ON g.id=s.grant_id JOIN monitor_auth.accounts a ON a.username=g.username CROSS JOIN monitor_auth.target_binding b WHERE s.token_hash=r.actor_session_hash AND s.grant_id=r.actor_grant_id AND s.kind='admin' AND s.expires_at>now() AND g.revoked_at IS NULL AND a.enabled AND a.revision=g.account_revision AND b.server_id=g.server_id AND b.issuer_hash=r.issuer_hash))));
$$;
REVOKE ALL ON FUNCTION monitor_auth.target_actor_valid(uuid,text) FROM PUBLIC;

-- Appended to the consolidated candidate 021, inside the protected migration transaction.
-- Exactly one account, including disabled accounts: there is no user-management API.
CREATE UNIQUE INDEX accounts_single_support_account ON monitor_auth.accounts ((true));
CREATE TABLE monitor_auth.initial_provision (
 username text PRIMARY KEY REFERENCES monitor_auth.accounts,
 receipt jsonb NOT NULL,
 activated_at timestamptz
);
CREATE TABLE monitor_auth.recovery_batches (
 id uuid PRIMARY KEY,
 username text NOT NULL REFERENCES monitor_auth.accounts,
 grant_id uuid NOT NULL REFERENCES monitor_auth.grants,
 account_revision bigint NOT NULL,
 code_hashes text[], ciphertext text,
 cipher_sha256 text NOT NULL CHECK(cipher_sha256 ~ '^[a-f0-9]{64}$'),
 recipient_sha256 text NOT NULL CHECK(recipient_sha256 ~ '^[a-f0-9]{64}$'),
 custody_ack_hash text NOT NULL CHECK(custody_ack_hash ~ '^[a-f0-9]{64}$'),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','activated','expired')),
 expires_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (CASE WHEN state='pending' THEN code_hashes IS NOT NULL AND cardinality(code_hashes)=8 AND ciphertext IS NOT NULL
        ELSE code_hashes IS NULL AND ciphertext IS NULL END)
);
CREATE UNIQUE INDEX recovery_one_pending ON monitor_auth.recovery_batches(username) WHERE state='pending';
REVOKE ALL ON SCHEMA monitor_auth FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA monitor_auth FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA monitor_auth FROM PUBLIC;
