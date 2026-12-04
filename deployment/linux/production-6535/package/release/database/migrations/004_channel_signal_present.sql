-- Ampliar el vocabulario de señal sin transformar observaciones históricas.
-- normal sigue siendo válido para chanStatus y resultados previos.
ALTER TABLE dvr_channels DROP CONSTRAINT dvr_channels_video_state_check;
ALTER TABLE dvr_channels ADD CONSTRAINT dvr_channels_video_state_check
  CHECK (video_state IN ('unverified','normal','signal_present','no_video'));
-- channels_observation_date ya exige fecha para cualquier estado verificado.
