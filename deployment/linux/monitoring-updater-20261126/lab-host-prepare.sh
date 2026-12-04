set -eu
test "$(hostname)" = monitor-phase11-lab
test -e /home/lab/setup-complete
test "$(lsblk -dn -o SIZE /dev/vda | xargs)" = 72G
sudo growpart /dev/vda 1 || test "$(lsblk -bn -o SIZE /dev/vda1 | head -1)" -gt 70000000000
sudo resize2fs /dev/vda1
sudo apt-get -o Acquire::http::Proxy=http://127.0.0.1:18080 -o Acquire::Retries=1 install -y --no-install-recommends nftables
sudo install -d -m 755 /usr/local/lib/node24
sudo cp -a /opt/node/. /usr/local/lib/node24/
sudo chown -R root:root /usr/local/lib/node24
test ! -e /usr/bin/node
sudo ln -s /usr/local/lib/node24/bin/node /usr/bin/node
df -h /
/usr/bin/node --version
sudo nft --version
