-- No se importan incidencias ni eventos anteriores. La bandeja es compartida por Soporte IT.
CREATE TABLE notification_incident_scope (
 incident_id bigint PRIMARY KEY REFERENCES incidents(id) ON DELETE RESTRICT
);
CREATE TABLE notifications (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 event_id bigint NOT NULL UNIQUE REFERENCES incident_events(id) ON DELETE RESTRICT,
 incident_id bigint NOT NULL REFERENCES incidents(id) ON DELETE RESTRICT,
 branch_number smallint NOT NULL CHECK(branch_number BETWEEN 1 AND 65),
 branch_name text NOT NULL,
 device_id bigint NOT NULL REFERENCES devices(id) ON DELETE RESTRICT,
 device_name text NOT NULL,
 channel_number integer,
 problem_type text NOT NULL CHECK(problem_type IN ('connection','hdd','signal')),
 status text NOT NULL CHECK(status IN ('open','acknowledged','resolved')),
 event_type text NOT NULL CHECK(event_type IN ('opened','recovered','status_changed')),
 created_at timestamptz NOT NULL,
 read_at timestamptz
);
CREATE INDEX notifications_history_idx ON notifications(created_at DESC,id DESC);
CREATE INDEX notifications_unread_idx ON notifications(id) WHERE read_at IS NULL;
CREATE INDEX notifications_filter_idx ON notifications(branch_number,problem_type,created_at DESC,id DESC);
CREATE TABLE notification_read_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 notification_id bigint NOT NULL UNIQUE REFERENCES notifications(id) ON DELETE RESTRICT,
 action text NOT NULL CHECK(action IN ('read_one','read_all')),
 actor text NOT NULL CHECK(actor='administrator'),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION capture_notification_scope() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.origin='automatic' THEN INSERT INTO notification_incident_scope(incident_id) VALUES(NEW.id); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER notification_scope_after_incident AFTER INSERT ON incidents FOR EACH ROW EXECUTE FUNCTION capture_notification_scope();
CREATE FUNCTION notify_incident_transition() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (NEW.event_type='opened' AND NEW.status='open' AND NEW.previous_status IS NULL)
 OR (NEW.event_type='recovered' AND NEW.status='resolved' AND NEW.previous_status IN ('open','acknowledged'))
 OR (NEW.event_type='status_changed' AND NEW.previous_status IS NOT NULL AND NEW.previous_status<>NEW.status) THEN
  INSERT INTO notifications(event_id,incident_id,branch_number,branch_name,device_id,device_name,channel_number,problem_type,status,event_type,created_at)
  SELECT NEW.id,i.id,b.number,b.name,d.id,d.name,c.channel_number,i.problem_type,NEW.status,NEW.event_type,NEW.created_at
  FROM notification_incident_scope s JOIN incidents i ON i.id=s.incident_id JOIN devices d ON d.id=i.device_id
  JOIN branches b ON b.id=d.branch_id LEFT JOIN dvr_channels c ON c.id=i.channel_id
  WHERE i.id=NEW.incident_id AND i.origin='automatic'
  ON CONFLICT(event_id) DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER notification_after_event AFTER INSERT ON incident_events FOR EACH ROW EXECUTE FUNCTION notify_incident_transition();