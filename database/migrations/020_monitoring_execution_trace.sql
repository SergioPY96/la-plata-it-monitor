-- Additive only: no activation, interval, credential, incident or check changes.
ALTER TABLE device_clock_monitoring
  ADD COLUMN last_valid_check_id bigint,
  ADD COLUMN last_valid_observed_at timestamptz,
  ADD COLUMN last_valid_details jsonb,
  ADD COLUMN last_http_attempt_at timestamptz,
  ADD FOREIGN KEY(last_valid_check_id,device_id) REFERENCES checks(id,device_id) ON DELETE RESTRICT;
-- Historical evidence retains its original timestamp and target signature.
UPDATE device_clock_monitoring m SET last_valid_check_id=c.id,
  last_valid_observed_at=c.finished_at,last_valid_details=c.details
FROM (SELECT DISTINCT ON(device_id) device_id,id,finished_at,details FROM checks
  WHERE check_type='automatic_clock' AND details->>'state'='verified'
    AND finished_at IS NOT NULL ORDER BY device_id,finished_at DESC,id DESC) c
WHERE c.device_id=m.device_id;

CREATE TABLE monitoring_executions (
  claim_token uuid PRIMARY KEY,
  device_id bigint NOT NULL REFERENCES devices(id) ON DELETE RESTRICT,
  instance_id uuid NOT NULL,
  kind text NOT NULL CHECK(kind IN('diagnostic','clock','recordings')),
  scheduled_at timestamptz NOT NULL,
  claimed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  started_at timestamptz,
  finished_at timestamptz,
  scheduler_delay_ms double precision,
  duration_ms double precision,
  outcome text NOT NULL DEFAULT 'claimed' CHECK(outcome IN('claimed','running','completed','not_started','error','abandoned')),
  reason text,
  check_id bigint,
  real_device_query boolean,
  request_count integer CHECK(request_count>=0),
  FOREIGN KEY(check_id,device_id) REFERENCES checks(id,device_id) ON DELETE RESTRICT,
  CHECK(reason IS NULL OR reason IN('busy','interrupted','authentication','authentication_cooldown','security_unavailable','target_not_authorized','device_error','database_unavailable','lease_expired','not_executed','unverifiable'))
);
CREATE INDEX monitoring_execution_history_idx ON monitoring_executions(device_id,claimed_at DESC);
CREATE INDEX monitoring_execution_pending_idx ON monitoring_executions(claimed_at) WHERE finished_at IS NULL;
CREATE INDEX checks_monitoring_claim_idx ON checks((details->>'monitoring_claim_token'))
  WHERE details ? 'monitoring_claim_token';
