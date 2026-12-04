import pathlib,os,socket,subprocess
assert os.getuid()==0 and socket.gethostname()=='monitor-phase11-lab'
p=pathlib.Path('/etc/systemd/system/lab-monitor-network-fixture.service');assert not p.exists()
p.write_text('[Unit]\nDescription=Isolated laboratory dummy interface, never production\nBefore=la-plata-it-monitor-pilot-network.service\n[Service]\nType=oneshot\nRemainAfterExit=yes\nExecStart=/usr/sbin/ip link add ens18 type dummy\nExecStart=/usr/sbin/ip addr add 10.0.111.140/32 dev ens18\nExecStart=/usr/sbin/ip link set ens18 up\nNoNewPrivileges=yes\nProtectSystem=strict\nProtectHome=yes\nCapabilityBoundingSet=CAP_NET_ADMIN\nRestrictAddressFamilies=AF_UNIX AF_NETLINK AF_INET\n[Install]\nWantedBy=multi-user.target\n')
os.chmod(p,0o644)
subprocess.run(['systemctl','daemon-reload'],check=True);subprocess.run(['systemctl','enable',p.name],check=True)
print('Only the isolated guest dummy interface will be recreated at reboot; monitor policies unchanged')
