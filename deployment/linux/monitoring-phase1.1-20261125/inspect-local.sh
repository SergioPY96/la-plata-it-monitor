set -eu
test "$(hostname)" = monitor-phase11-lab
printf 'SETUP='
test -f /home/lab/setup-complete && echo complete || echo pending
command -v node || true
command -v psql || true
sudo -n tail -10 /var/log/cloud-init-output.log
ps -eo comm | grep apt || true
curl --max-time 5 --fail http://127.0.0.1:18080/meta-data || true
