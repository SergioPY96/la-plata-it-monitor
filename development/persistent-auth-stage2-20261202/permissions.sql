-- Isolated laboratory only. These roles/functions are not a production migration.
CREATE ROLE authlab_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE ROLE authlab_reader LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
CREATE ROLE authlab_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
REVOKE ALL ON SCHEMA monitor_auth FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA monitor_auth FROM PUBLIC;
GRANT USAGE ON SCHEMA monitor_auth TO authlab_runtime,authlab_owner;
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA monitor_auth TO authlab_runtime;
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA monitor_auth TO authlab_runtime;
GRANT SELECT ON monitor_auth.accounts,monitor_auth.grants,monitor_auth.sessions TO authlab_owner;
-- PostgreSQL row locks require UPDATE on at least one column. The function owner
-- cannot log in; runtime/reader are not members and cannot update these columns
-- through this function. Keep revocation serialized with the actual write.
GRANT UPDATE(username) ON monitor_auth.accounts TO authlab_owner;
GRANT UPDATE(id) ON monitor_auth.grants TO authlab_owner;
GRANT UPDATE(token_hash) ON monitor_auth.sessions TO authlab_owner;
CREATE SCHEMA lab_monitor AUTHORIZATION authlab_owner;
CREATE TABLE lab_monitor.equipment(id integer PRIMARY KEY,label text NOT NULL,revision integer NOT NULL DEFAULT 0);
INSERT INTO lab_monitor.equipment VALUES(1,'DVR simulado 01',0),(2,'DVR simulado 03',0);
ALTER TABLE lab_monitor.equipment OWNER TO authlab_owner;
CREATE VIEW lab_monitor.stored_summary AS SELECT id,label,revision FROM lab_monitor.equipment;
ALTER VIEW lab_monitor.stored_summary OWNER TO authlab_owner;
GRANT USAGE ON SCHEMA lab_monitor TO authlab_reader,authlab_runtime;
GRANT SELECT ON lab_monitor.stored_summary TO authlab_reader;
CREATE FUNCTION lab_monitor.update_label(p_token text,p_id integer,p_label text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid; result integer;
BEGIN
 IF p_token !~ '^lpaccess_[A-Za-z0-9_-]{43}$' THEN RAISE EXCEPTION 'admin_session_required' USING ERRCODE='28000';END IF;
 SELECT g.id INTO actor FROM monitor_auth.sessions s JOIN monitor_auth.grants g ON g.id=s.grant_id JOIN monitor_auth.accounts a ON a.username=g.username
 WHERE s.token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex') AND s.kind='admin' AND s.expires_at>now() AND g.revoked_at IS NULL AND a.enabled AND a.revision=g.account_revision
 FOR SHARE OF a,g,s;
 IF actor IS NULL THEN RAISE EXCEPTION 'admin_session_rejected' USING ERRCODE='28000';END IF;
 IF length(p_label)<1 OR length(p_label)>80 THEN RAISE EXCEPTION 'invalid_label';END IF;
 UPDATE lab_monitor.equipment SET label=p_label,revision=revision+1 WHERE id=p_id RETURNING revision INTO result;
 IF result IS NULL THEN RAISE EXCEPTION 'equipment_not_found';END IF;
 RETURN result;
END;$$;
ALTER FUNCTION lab_monitor.update_label(text,integer,text) OWNER TO authlab_owner;
REVOKE ALL ON FUNCTION lab_monitor.update_label(text,integer,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION lab_monitor.update_label(text,integer,text) TO authlab_runtime;
