set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo -u postgres psql -XqAt -v ON_ERROR_STOP=1 -d laplata_monitor_pilot -c "SELECT json_build_object('revision',(SELECT revision FROM monitor_auth.accounts WHERE username='soporte.it'),'available_codes',(SELECT count(*) FROM monitor_auth.recovery WHERE used_at IS NULL),'recovery_events',(SELECT count(*) FROM monitor_auth.audit WHERE event='password_recovered'),'activated_cipher',(SELECT cipher_sha256 FROM monitor_auth.recovery_batches WHERE state='activated' ORDER BY created_at DESC LIMIT 1))"
