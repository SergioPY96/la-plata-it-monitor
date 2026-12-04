-- Lectura exclusiva de hora; no autoriza configurar los DVR.
CREATE TABLE device_clock_monitoring (
 device_id bigint PRIMARY KEY REFERENCES devices(id) ON DELETE RESTRICT,
 next_due_at timestamptz NOT NULL DEFAULT now()+interval '15 minutes',
 last_attempt_at timestamptz, last_check_id bigint, last_outcome text,last_error_category text,
 rule_state jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(rule_state)='object'),
 details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(details)='object'),
 FOREIGN KEY(last_check_id,device_id) REFERENCES checks(id,device_id) ON DELETE RESTRICT
);
CREATE INDEX device_clock_due_idx ON device_clock_monitoring(next_due_at,device_id);
ALTER TABLE device_monitoring DROP CONSTRAINT device_monitoring_claimed_kind_check;
ALTER TABLE device_monitoring ADD CONSTRAINT device_monitoring_claimed_kind_check CHECK(claimed_kind IN ('diagnostic','recordings','clock'));
ALTER TABLE incidents DROP CONSTRAINT incidents_problem_type_check;
ALTER TABLE incidents ADD CONSTRAINT incidents_problem_type_check CHECK(problem_type IN ('connection','hdd','signal','recording','clock'));
ALTER TABLE notifications DROP CONSTRAINT notifications_problem_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_problem_type_check CHECK(problem_type IN ('connection','hdd','signal','recording','clock'));
CREATE INDEX checks_clock_history_idx ON checks(device_id,started_at DESC,id DESC) WHERE check_type='automatic_clock';
INSERT INTO device_clock_monitoring(device_id,next_due_at)
 SELECT id,now()+make_interval(secs=>(id%30)::int) FROM devices WHERE device_type='dvr' AND lifecycle_status='active';