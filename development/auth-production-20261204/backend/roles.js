// Generate ACL statements only for explicit, pre-existing monitor-specific roles.
// Does not CREATE LOGINs/passwords or grant membership in the protected owner.
export function authRoleSql(roles){
 const names=['runtime','bootstrap','reader','owner','controller','backup'];
 if(!roles||Object.keys(roles).sort().join()!==names.sort().join()||new Set(Object.values(roles)).size!==6||Object.values(roles).some(v=>!/^laplata_auth_[a-z0-9_]{1,40}$/.test(v)))throw Error('EXPLICIT_DISTINCT_MONITOR_ROLES_REQUIRED');
 const q=key=>'"'+roles[key]+'"',list=names.map(q).join(',');
 return `
 DO $$ DECLARE r record; BEGIN
  IF (SELECT count(*) FROM pg_roles WHERE rolname IN (${names.map(k=>"'"+roles[k]+"'").join(',')}))<>6 THEN RAISE EXCEPTION 'auth_roles_missing'; END IF;
  FOR r IN SELECT * FROM pg_roles WHERE rolname IN (${names.map(k=>"'"+roles[k]+"'").join(',')}) LOOP
   IF r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication OR r.rolbypassrls THEN RAISE EXCEPTION 'unsafe_auth_role'; END IF;
  END LOOP;
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='${roles.owner}' AND rolcanlogin) THEN RAISE EXCEPTION 'owner_must_not_login'; END IF;
  IF pg_has_role('${roles.runtime}','${roles.owner}','MEMBER') OR pg_has_role('${roles.reader}','${roles.owner}','MEMBER') THEN RAISE EXCEPTION 'owner_membership_forbidden'; END IF;
 END $$;
 REVOKE ALL ON SCHEMA monitor_auth FROM PUBLIC,${list};
 REVOKE ALL ON ALL TABLES IN SCHEMA monitor_auth FROM PUBLIC,${list};
 REVOKE ALL ON ALL SEQUENCES IN SCHEMA monitor_auth FROM PUBLIC,${list};
 REVOKE ALL ON ALL FUNCTIONS IN SCHEMA monitor_auth FROM PUBLIC,${list};
 GRANT USAGE ON SCHEMA monitor_auth TO ${list};
 GRANT SELECT ON monitor_auth.accounts,monitor_auth.grants,monitor_auth.sessions,monitor_auth.proofs,monitor_auth.used_refresh,monitor_auth.recovery,monitor_auth.recovery_batches,monitor_auth.rate_limits TO ${q('runtime')};
 GRANT INSERT,UPDATE,DELETE ON monitor_auth.grants,monitor_auth.sessions,monitor_auth.proofs,monitor_auth.used_refresh,monitor_auth.rate_limits TO ${q('runtime')};
 GRANT UPDATE(password_hash,revision) ON monitor_auth.accounts TO ${q('runtime')};
 GRANT INSERT ON monitor_auth.recovery TO ${q('runtime')};
 GRANT UPDATE(used_at) ON monitor_auth.recovery TO ${q('runtime')};
 GRANT INSERT,UPDATE ON monitor_auth.recovery_batches TO ${q('runtime')};
 GRANT INSERT ON monitor_auth.audit TO ${q('runtime')};
 GRANT USAGE ON SEQUENCE monitor_auth.audit_id_seq TO ${q('runtime')},${q('bootstrap')};
 GRANT SELECT ON monitor_auth.accounts,monitor_auth.recovery,monitor_auth.initial_provision TO ${q('bootstrap')};
 GRANT INSERT ON monitor_auth.accounts,monitor_auth.recovery,monitor_auth.initial_provision,monitor_auth.audit TO ${q('bootstrap')};
 GRANT UPDATE(enabled) ON monitor_auth.accounts TO ${q('bootstrap')};
 GRANT UPDATE(activated_at) ON monitor_auth.initial_provision TO ${q('bootstrap')};
 GRANT SELECT ON ALL TABLES IN SCHEMA monitor_auth TO ${q('backup')};
 GRANT SELECT ON ALL SEQUENCES IN SCHEMA monitor_auth TO ${q('backup')};
 GRANT SELECT ON monitor_auth.accounts,monitor_auth.grants,monitor_auth.sessions,monitor_auth.proofs,monitor_auth.target_binding TO ${q('owner')};
 GRANT UPDATE(used_at) ON monitor_auth.proofs TO ${q('owner')};
 -- SELECT FOR SHARE requires UPDATE privilege; retain the locks that serialize
 -- authorization with revocation. This owner is NOLOGIN and cannot be assumed.
 GRANT UPDATE(revision) ON monitor_auth.accounts TO ${q('owner')};
 GRANT UPDATE(revoked_at) ON monitor_auth.grants TO ${q('owner')};
 GRANT UPDATE(expires_at) ON monitor_auth.sessions TO ${q('owner')};
 GRANT USAGE ON SCHEMA public TO ${q('owner')},${q('runtime')},${q('controller')};
 GRANT SELECT ON public.branches,public.devices,public.device_target_requests,public.device_target_permissions,public.admin_sessions,public.admin_authorizations TO ${q('owner')};
 GRANT SELECT(device_id) ON public.device_onboarding TO ${q('owner')};
 GRANT INSERT,UPDATE ON public.device_target_requests,public.device_target_permissions TO ${q('owner')};
 GRANT INSERT ON public.device_target_audit TO ${q('owner')};
 GRANT UPDATE(enabled) ON public.devices TO ${q('owner')};
 GRANT UPDATE(status,last_error_code,lease_token,lease_until) ON public.device_onboarding TO ${q('owner')};
 GRANT USAGE ON SEQUENCE public.device_target_audit_id_seq TO ${q('owner')};
 ALTER FUNCTION public.request_device_target_persistent(text,text,uuid,text,integer,inet,integer,text,text,text,text) OWNER TO ${q('owner')};
 ALTER FUNCTION monitor_auth.target_actor_valid(uuid,text) OWNER TO ${q('owner')};
 GRANT EXECUTE ON FUNCTION monitor_auth.target_actor_valid(uuid,text) TO ${q('controller')},${q('runtime')};
 GRANT EXECUTE ON FUNCTION public.request_device_target_persistent(text,text,uuid,text,integer,inet,integer,text,text,text,text) TO ${q('runtime')};
 REVOKE ALL ON FUNCTION public.request_device_target_persistent(text,text,uuid,text,integer,inet,integer,text,text,text,text) FROM PUBLIC,${q('reader')};
 `;
}
