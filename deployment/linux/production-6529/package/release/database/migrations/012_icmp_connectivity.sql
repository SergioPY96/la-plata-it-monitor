-- Solo amplia metodos de sondeo. No habilita destinos ni cambia historicos.
ALTER TABLE device_monitoring DROP CONSTRAINT device_monitoring_check_method_check;
ALTER TABLE device_monitoring ADD CONSTRAINT device_monitoring_check_method_check CHECK (check_method IN ('isapi','tcp_connect','icmp_echo'));
CREATE INDEX checks_automatic_icmp_idx ON checks(device_id,started_at DESC,id DESC) WHERE check_type='automatic_icmp';
