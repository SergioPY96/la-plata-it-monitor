-- Control administrativo de destinos y alta periodica. No habilita dispositivos existentes.
CREATE TABLE device_target_permissions (
 id uuid PRIMARY KEY, branch_id bigint NOT NULL REFERENCES branches(id), ip_address inet NOT NULL,
 port integer NOT NULL CHECK(port BETWEEN 1 AND 65535), protocol text NOT NULL CHECK(protocol IN ('http','https')),
 protection text NOT NULL CHECK(protection IN ('vpn','https')), ca_selector text NOT NULL DEFAULT 'system',
 desired_enabled boolean NOT NULL DEFAULT false, applied_enabled boolean NOT NULL DEFAULT false,
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0), applied_revision bigint NOT NULL DEFAULT 0 CHECK(applied_revision>=0),
 last_error_code text, changed_at timestamptz NOT NULL DEFAULT now(), synchronized_at timestamptz,
 UNIQUE(ip_address,port,protocol), CHECK(family(ip_address)=4 AND masklen(ip_address)=32),
 CHECK((protocol='http' AND protection='vpn' AND ca_selector='system') OR (protocol='https' AND protection='https'))
);
CREATE TABLE device_target_requests (
 id uuid PRIMARY KEY, target_id uuid NOT NULL REFERENCES device_target_permissions(id),
 action text NOT NULL CHECK(action IN ('authorize','revoke')),
 target_revision bigint NOT NULL CHECK(target_revision>0), payload jsonb NOT NULL,
 actor_authorization_id uuid NOT NULL REFERENCES admin_authorizations(id),
 actor_session_hash text NOT NULL CHECK(actor_session_hash ~ '^[a-f0-9]{64}$'),
 issuer_hash text NOT NULL CHECK(issuer_hash ~ '^[a-f0-9]{64}$'),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','applied','rejected','superseded')),
 error_code text, requested_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz
);
CREATE INDEX device_target_pending_idx ON device_target_requests(requested_at) WHERE status='pending';
CREATE TABLE device_target_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, target_id uuid REFERENCES device_target_permissions(id),
 request_id uuid REFERENCES device_target_requests(id), action text NOT NULL,
 actor_authorization_id uuid, at timestamptz NOT NULL DEFAULT now(), details jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE VIEW device_target_status AS
SELECT p.id,b.number AS branch_number,host(p.ip_address) AS ip_address,p.port,p.protocol,p.protection,p.ca_selector,
 p.desired_enabled,p.applied_enabled,p.revision,p.applied_revision,p.last_error_code,p.changed_at,p.synchronized_at,
 CASE WHEN p.last_error_code IS NOT NULL THEN 'failed' WHEN p.desired_enabled AND p.applied_enabled AND p.revision=p.applied_revision THEN 'active'
 WHEN NOT p.desired_enabled AND NOT p.applied_enabled THEN 'revoked' WHEN NOT p.desired_enabled THEN 'revoking' ELSE 'pending' END AS state
FROM device_target_permissions p JOIN branches b ON b.id=p.branch_id;
CREATE VIEW device_target_request_status AS
SELECT id,target_id,action,target_revision,status,error_code,requested_at,completed_at FROM device_target_requests;

CREATE FUNCTION request_device_target(p_session_hash text,p_issuer_hash text,p_request_id uuid,p_action text,p_branch integer,p_ip inet,p_port integer,p_protocol text,p_protection text,p_ca text)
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
  IF previous.actor_authorization_id<>actor OR previous.payload<>body THEN RAISE EXCEPTION 'request_id_conflict' USING ERRCODE='23505'; END IF;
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
END $$;
DO $$ BEGIN
 EXECUTE format('ALTER FUNCTION %I.request_device_target(text,text,uuid,text,integer,inet,integer,text,text,text) SET search_path = %I, pg_catalog',current_schema(),current_schema());
 EXECUTE format('REVOKE ALL ON FUNCTION %I.request_device_target(text,text,uuid,text,integer,inet,integer,text,text,text) FROM PUBLIC',current_schema());
END $$;

CREATE TABLE device_onboarding (
 device_id bigint PRIMARY KEY REFERENCES devices(id) ON DELETE RESTRICT,
 actor_hash text NOT NULL CHECK(actor_hash ~ '^[a-f0-9]{64}$'), enable_branch boolean NOT NULL DEFAULT false,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','ready','waiting_branch','waiting_security','cancelled')),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0), next_attempt_at timestamptz NOT NULL DEFAULT now(),
 lease_token uuid, lease_until timestamptz, last_error_code text, created_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz
);
CREATE INDEX device_onboarding_due_idx ON device_onboarding(next_attempt_at) WHERE status<>'ready' AND status<>'cancelled';