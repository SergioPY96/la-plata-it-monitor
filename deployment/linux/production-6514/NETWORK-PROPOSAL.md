# Red propuesta 6.5.14 — NO APLICAR

La FaseA autorizada no constituye aprobación permanente del destino en el backend/firewall. No se instala tabla ni se cambia la6.5.12. Su ensure-network solo acepta phase=empty/render exacto; una transición operativa requiere versión/revisión/aprobación nuevas, nunca editar su hash para saltar el guardián.

Propuesta conceptual para el UID exclusivo, NO lpsupp/root: conservar PG127.0.0.1:5432 y respuestasHTTPS127.0.0.1:8443. Añadir conjuntos exactos de pares IPv4/puerto TCP y direcciones ICMP, inicialmente VACÍOS. El administrador servidor los deriva de dispositivos registrados/activos y autorización explícita; frontend no puede alterar conjuntos. No usar redes /24 ni inferir .1/.2/.5/.6/.8.

```nft
# Plantilla no instalable: MONITOR_UID requiere identidad dedicada verificada.
table inet laplata_monitor {
 set approved_tcp { type ipv4_addr . inet_service; }
 set approved_icmp { type ipv4_addr; }
 chain monitor_output {
  type filter hook output priority 10; policy accept;
  meta skuid MONITOR_UID oifname "lo" ip daddr 127.0.0.1 tcp dport 5432 ct state { new, established } accept
  meta skuid MONITOR_UID oifname "lo" ip saddr 127.0.0.1 ip daddr 127.0.0.1 tcp sport 8443 ct state established accept
  meta skuid MONITOR_UID ip daddr . tcp dport @approved_tcp accept
  meta skuid MONITOR_UID ip daddr @approved_icmp icmp type echo-request accept
  meta skuid MONITOR_UID reject
 }
 chain monitor_input {
  type filter hook input priority 10; policy accept;
  tcp dport 8443 iifname != "lo" drop
  meta nfproto ipv6 tcp dport 8443 drop
  tcp dport 8443 ip daddr != 127.0.0.1 drop
 }
}
```

No contiene entradas para sucursal65 ni autoriza aún ISAPI. No se aplica este texto: requiere parser nft nativo y sondas con simuladores aprobados, revisión de conntrack/firewall global y rama operativa del verificador. No introducir accept genérico de tráfico established del UID que mantenga destinos revocados. Tras reemplazo/retiro, retirar únicamente los pares de ese equipo; conexiones nuevas y existentes deben quedar cubiertas por la política revisada.

El firewall solo decide destino/transporte; no autoriza credenciales, rutas HTTP, POST de búsqueda o escritura en dispositivo. Mantener allowlist ISAPI/SSRF del backend, cifrado AES externo, token administrativo y TLS válido. IP literal inventariada, límites por endpoint y capacidad detectada siguen siendo obligatorios. Preferir HTTPS validado; HTTP no se habilita con contraseñas hasta aprobar el canal cifrado y el riesgo del último tramo. No desactivar certificados globalmente.

Para UDP/SNMP/SIP se requiere otra propuesta explícita de pares/protocolos, no abrir todos los UDP. SNMPv3 authPriv cuando exista compatibilidad probada; no deducir community/defaults ni usar credenciales genéricas. ICMP bajo NoNewPrivileges/capabilitiesvacías requiere comprobar ping_group_range/socket no privilegiado del UID; no conceder CAP_NET_RAW al Node global para resolverlo automáticamente.

El éxito de una conexión como lpsupp no demostraría conectividad del servicio: este tiene otro UID, sandbox y tabla exacta. En esta etapa no se cambian UFW/nftables/rutas/VPN/Nginx ni se realizan sondas fuera del único destino confirmado.