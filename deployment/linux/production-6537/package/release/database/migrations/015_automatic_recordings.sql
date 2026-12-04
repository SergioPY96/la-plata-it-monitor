-- Verificaciones de grabaciones independientes y deshabilitadas por defecto.
ALTER TABLE device_monitoring ADD COLUMN claimed_kind text NOT NULL DEFAULT 'diagnostic' CHECK(claimed_kind IN ('diagnostic','recordings'));
CREATE TABLE device_recording_monitoring (
 device_id bigint PRIMARY KEY REFERENCES devices(id) ON DELETE RESTRICT,
 enabled boolean NOT NULL DEFAULT false,
 interval_seconds integer NOT NULL DEFAULT 3600 CHECK(interval_seconds BETWEEN 900 AND 86400),
 period text NOT NULL DEFAULT '24h' CHECK(period IN ('15m','24h','7d')),
 mode text NOT NULL DEFAULT 'motion' CHECK(mode IN ('motion','continuous','unknown')),
 gap_minutes integer NOT NULL DEFAULT 60 CHECK(gap_minutes BETWEEN 15 AND 10080),
 revision bigint NOT NULL DEFAULT 1, next_due_at timestamptz NOT NULL DEFAULT now()+interval '1 hour',
 last_attempt_at timestamptz,last_check_id bigint REFERENCES checks(id),last_outcome text,last_error_category text
);
CREATE TABLE channel_recording_expectations (
 channel_id bigint PRIMARY KEY, device_id bigint NOT NULL,
 mode text NOT NULL CHECK(mode IN ('motion','continuous','unknown')),
 gap_minutes integer NOT NULL CHECK(gap_minutes BETWEEN 15 AND 10080),
 FOREIGN KEY(channel_id,device_id) REFERENCES dvr_channels(id,device_id) ON DELETE RESTRICT
);
ALTER TABLE incidents DROP CONSTRAINT incidents_problem_type_check, DROP CONSTRAINT automatic_incident_scope;
ALTER TABLE incidents ADD CONSTRAINT incidents_problem_type_check CHECK(problem_type IN ('connection','hdd','signal','recording')),
 ADD CONSTRAINT automatic_incident_scope CHECK(origin<>'automatic' OR (problem_type IS NOT NULL AND ((problem_type IN ('signal','recording'))=(channel_id IS NOT NULL))));
ALTER TABLE incident_rules_state DROP CONSTRAINT incident_rules_state_problem_type_check;
ALTER TABLE incident_rules_state ADD CONSTRAINT incident_rules_state_problem_type_check CHECK(problem_type IN ('connection','hdd','signal','recording'));
DO $$ DECLARE constraint_name text; BEGIN
 FOR constraint_name IN SELECT conname FROM pg_constraint WHERE conrelid='incident_rules_state'::regclass AND contype='c' AND pg_get_constraintdef(oid) LIKE '%signal%channel_id%' LOOP
 EXECUTE format('ALTER TABLE incident_rules_state DROP CONSTRAINT %I',constraint_name);
 END LOOP;
END $$;
ALTER TABLE incident_rules_state ADD CONSTRAINT incident_rule_channel_scope CHECK((problem_type IN ('signal','recording'))=(channel_id IS NOT NULL));
ALTER TABLE notifications DROP CONSTRAINT notifications_problem_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_problem_type_check CHECK(problem_type IN ('connection','hdd','signal','recording'));
CREATE TABLE incident_recording_cursor (
 device_id bigint PRIMARY KEY REFERENCES devices(id) ON DELETE RESTRICT,
 last_check_id bigint NOT NULL,target_signature text,
 FOREIGN KEY(last_check_id,device_id) REFERENCES checks(id,device_id) ON DELETE RESTRICT
);
CREATE INDEX checks_recording_history_idx ON checks(device_id,started_at DESC,id DESC) WHERE check_type IN ('manual_recordings','automatic_recordings');
CREATE TABLE channel_recording_evidence (
 channel_id bigint PRIMARY KEY,device_id bigint NOT NULL,source_check_id bigint NOT NULL REFERENCES checks(id),
 target_signature text NOT NULL,last_recording_at timestamptz NOT NULL,last_recording_end_at timestamptz NOT NULL,observed_at timestamptz NOT NULL,
 FOREIGN KEY(channel_id,device_id) REFERENCES dvr_channels(id,device_id) ON DELETE RESTRICT
);
