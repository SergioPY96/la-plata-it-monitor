-- Solo permisos manuales nacidos de una detección aprobada. Sin red ni backfill especulativo.
CREATE TABLE device_manual_isapi_targets (
 device_id bigint PRIMARY KEY REFERENCES device_registrations(device_id) ON DELETE RESTRICT,
 branch_id bigint NOT NULL,
 ip_address inet NOT NULL CHECK (family(ip_address)=4 AND masklen(ip_address)=32),
 port integer NOT NULL CHECK(port BETWEEN 1 AND 65535),
 protocol text NOT NULL CHECK(protocol IN ('http','https')),
 allow_insecure_http boolean NOT NULL DEFAULT false,
 ca_file text,
 granted_at timestamptz NOT NULL DEFAULT now(),
 revoked_at timestamptz,
 FOREIGN KEY(device_id,branch_id) REFERENCES devices(id,branch_id) ON DELETE RESTRICT,
 CHECK(protocol<>'http' OR allow_insecure_http),
 CHECK(ca_file IS NULL OR btrim(ca_file)<>''),
 CHECK(revoked_at IS NULL OR revoked_at>=granted_at)
);
