set -eu
test "$(hostname)" = monitor-phase11-lab
{
  uname -srmo
  node --version
  /usr/lib/postgresql/16/bin/postgres --version
  systemd --version | head -1
  stat -fc 'CGROUP_FS=%T' /sys/fs/cgroup
  findmnt -n -o FSTYPE /
  getconf _NPROCESSORS_ONLN
  awk '/MemTotal/{print "RAM_KIB=" $2}' /proc/meminfo
  printf 'EMULATOR=TCG; PRODUCTION_HARDWARE_MEASUREMENT=NO\n'
} > /home/lab/results/ENVIRONMENT-DETAIL.txt
cat /home/lab/results/ENVIRONMENT-DETAIL.txt
