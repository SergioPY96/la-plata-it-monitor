-- Perfil horario por DVR, solo después de validación administrativa.
ALTER TABLE device_recording_monitoring
 ADD COLUMN time_basis text NOT NULL DEFAULT 'protocol' CHECK(time_basis IN ('protocol','dvr_local')),
 ADD COLUMN time_basis_reference text,
 ADD CONSTRAINT recording_time_basis_approval CHECK(time_basis='protocol' OR (time_basis_reference IS NOT NULL AND length(btrim(time_basis_reference)) BETWEEN 1 AND 160));

ALTER TABLE device_recording_monitoring ADD CONSTRAINT continuous_recording_time_approval CHECK(mode<>'continuous' OR (time_basis_reference IS NOT NULL AND length(btrim(time_basis_reference)) BETWEEN 1 AND 160));
