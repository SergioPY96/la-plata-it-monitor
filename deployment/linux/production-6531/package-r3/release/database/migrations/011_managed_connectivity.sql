-- Amplia inventario y metodos; nunca habilita equipos o el programador.
ALTER TABLE devices DROP CONSTRAINT devices_device_type_check;
ALTER TABLE devices ADD CONSTRAINT devices_device_type_check CHECK (device_type IN ('dvr','nvr','camera','computer','ip_phone','router','printer','gateway','other'));
ALTER TABLE device_monitoring ADD COLUMN check_method text NOT NULL DEFAULT 'isapi' CHECK (check_method IN ('isapi','tcp_connect'));
CREATE INDEX checks_automatic_connectivity_idx ON checks(device_id,started_at DESC,id DESC) WHERE check_type='automatic_tcp';
