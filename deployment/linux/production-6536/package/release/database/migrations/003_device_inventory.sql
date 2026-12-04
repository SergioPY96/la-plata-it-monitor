-- Inventario: no consulta equipos, no cambia estados ni habilita monitoreo.
ALTER TABLE devices ADD COLUMN protocol text
  CHECK (protocol IN ('http','https','rtsp','onvif','tcp','udp','snmp','sip'));
CREATE UNIQUE INDEX devices_branch_ip_unique ON devices(branch_id, ip_address);
ALTER TABLE devices ADD CONSTRAINT devices_id_branch_unique UNIQUE(id, branch_id);
ALTER TABLE devices ADD CONSTRAINT devices_id_branch_type_unique UNIQUE(id, branch_id, device_type);

ALTER TABLE dvr_channels ADD COLUMN branch_id bigint;
UPDATE dvr_channels c SET branch_id = d.branch_id FROM devices d WHERE c.device_id = d.id;
ALTER TABLE dvr_channels ALTER COLUMN branch_id SET NOT NULL;
ALTER TABLE dvr_channels ADD COLUMN camera_device_id bigint;
ALTER TABLE dvr_channels ADD COLUMN camera_type text GENERATED ALWAYS AS ('camera'::text) STORED;
ALTER TABLE dvr_channels ADD COLUMN video_state text NOT NULL DEFAULT 'unverified'
  CHECK (video_state IN ('unverified','normal','no_video'));
ALTER TABLE dvr_channels ADD COLUMN last_checked_at timestamptz;
ALTER TABLE dvr_channels ADD CONSTRAINT channels_observation_date
  CHECK (video_state = 'unverified' OR last_checked_at IS NOT NULL);
ALTER TABLE dvr_channels ADD CONSTRAINT channels_recorder_branch_fk
  FOREIGN KEY(device_id,branch_id) REFERENCES devices(id,branch_id) ON DELETE RESTRICT;
ALTER TABLE dvr_channels ADD CONSTRAINT channels_camera_branch_type_fk
  FOREIGN KEY(camera_device_id,branch_id,camera_type)
  REFERENCES devices(id,branch_id,device_type) ON DELETE RESTRICT;
CREATE UNIQUE INDEX channels_camera_per_recorder_unique
  ON dvr_channels(device_id,camera_device_id) WHERE camera_device_id IS NOT NULL;

CREATE FUNCTION inventory_check_channel_capacity() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE capacity integer;
BEGIN
  SELECT channel_capacity INTO capacity FROM devices WHERE id=NEW.device_id FOR UPDATE;
  IF capacity IS NOT NULL AND NEW.channel_number > capacity THEN
    RAISE EXCEPTION 'Channel exceeds recorder capacity' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER inventory_channel_capacity BEFORE INSERT OR UPDATE ON dvr_channels
  FOR EACH ROW EXECUTE FUNCTION inventory_check_channel_capacity();
CREATE FUNCTION inventory_check_capacity_reduction() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.channel_capacity IS NOT NULL AND EXISTS (
    SELECT 1 FROM dvr_channels WHERE device_id=NEW.id AND channel_number>NEW.channel_capacity
  ) THEN
    RAISE EXCEPTION 'Capacity below registered channels' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER inventory_capacity_reduction BEFORE UPDATE OF channel_capacity ON devices
  FOR EACH ROW EXECUTE FUNCTION inventory_check_capacity_reduction();
