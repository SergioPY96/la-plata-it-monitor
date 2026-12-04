test "$(hostname)" = monitor-phase11-lab || exit 1
sudo systemctl show laplata-cms-cap-controller.service laplata-cms-cap-encrypt.service laplata-cms-cap-decrypt.service -p Id -p ActiveState -p SubState -p Result -p ExecMainStatus -p MemoryPeak
sudo journalctl -u laplata-cms-cap-controller --no-pager -n 10
