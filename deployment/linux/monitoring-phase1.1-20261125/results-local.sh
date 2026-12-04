set -eu
test "$(hostname)" = monitor-phase11-lab
for name in MIGRATION-UBUNTU-FINAL MIGRATION-EXPANDED-UBUNTU BACKEND-UBUNTU LOAD-UBUNTU SUPPLEMENT-UBUNTU READER-PROOF-UBUNTU PACKAGE-NATIVE-TEST; do
  if test -f "/home/lab/results/$name.log"; then
    printf '\n%s\n' "$name"
    tail -12 "/home/lab/results/$name.log"
  fi
done
for unit in migration migration-expanded unit load worker supplement critical package reader-proof; do
  printf '%s ' "$unit"
  sudo -n systemctl show "laplata-phase11-$unit.service" -p ActiveState -p SubState -p MemoryCurrent --value | tr '\n' ' '
  printf '\n'
done
