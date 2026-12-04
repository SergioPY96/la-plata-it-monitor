-- SOLO para una copia restaurada independiente. Nunca ejecutar sobre el piloto activo.
BEGIN;
DO $$ BEGIN
 IF current_database() !~ '^laplata_monitor_restore_[a-f0-9]{12}$' THEN
  RAISE EXCEPTION 'Se requiere una base restaurada independiente';
 END IF;
END $$;
UPDATE monitoring_control SET enabled=false,revision=revision+1,paused_at=now(),updated_at=now() WHERE id=1;
WITH revoked AS (
 UPDATE admin_authorizations SET revoked_at=now() WHERE revoked_at IS NULL RETURNING id
)
INSERT INTO admin_authorization_audit(authorization_id,action,actor)
 SELECT id,'revoked','administrator' FROM revoked;
COMMIT;