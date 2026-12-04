set -eu
test "$(hostname)" = monitor-phase11-lab
for name in BACKEND-UBUNTU LOAD-UBUNTU; do
  if test -f "/home/lab/results/$name.log"; then
    printf '\n%s\n' "$name"
    grep -n -A 16 '^not ok' "/home/lab/results/$name.log" || true
    tail -9 "/home/lab/results/$name.log"
  fi
done
