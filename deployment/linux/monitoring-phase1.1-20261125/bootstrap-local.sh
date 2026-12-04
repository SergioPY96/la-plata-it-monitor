set -eu
test "$(hostname)" = monitor-phase11-lab
# Only this disposable guest is changed. Keep QEMU restrict=on; public repository
# traffic travels through a loopback SSH reverse forward and host allowlist.
sudo -n sh -c 'printf "Acquire::http::Proxy \"http://127.0.0.1:18080\";\n" > /etc/apt/apt.conf.d/90cloud-init-aptproxy'
sudo -n pkill -x apt-get || true
sleep 2
sudo -n apt-get -o Acquire::Retries=2 -o Acquire::http::Timeout=15 update
sudo -n DEBIAN_FRONTEND=noninteractive apt-get -y install postgresql-16 postgresql-client-16 openssl curl
curl --fail http://127.0.0.1:18080/node.tar.xz -o /tmp/node.tar.xz
sudo -n mkdir -p /opt/node
sudo -n tar -xJf /tmp/node.tar.xz -C /opt/node --strip-components=1
sudo -n ln -sf /opt/node/bin/node /usr/local/bin/node
sudo -n ln -sf /opt/node/bin/npm /usr/local/bin/npm
touch /home/lab/setup-complete
node --version
/usr/lib/postgresql/16/bin/postgres --version
