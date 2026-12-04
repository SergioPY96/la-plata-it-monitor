# Operación y ampliación del piloto 6.5.27

## Cliente Windows

Usar artifacts/LaPlataITMonitor-6527.exe. Servidor HTTPS: https://10.0.111.140:9443. El panel abre sin login interactivo; las escrituras requieren autorización real del backend. La clave administrativa y su protección DPAPI entregadas en la etapa 6.5.26 siguen vigentes, sin rotación ni copia nueva.

```powershell
node 'C:\Proyectos\la-plata-it-monitor\deployment\linux\production-6526\admin-client.cjs' clipboard
```

Pegar en la autorización de Dispositivos y después limpiar el portapapeles:

```powershell
Set-Clipboard -Value ''
```

## Equipos reales

| Sucursal | Equipo registrado | Dirección | Método activo | Intervalo |
| --- | --- | --- | --- | --- |
| 65 | DVR Hikvision, ID 1 | 172.168.165.8:80 | TCP, sin credenciales ni bytes HTTP | 900 segundos |

No se deducen IP de routers, gateways, cámaras, computadoras ni teléfonos. Para cada alta faltante informar nombre, tipo, IP exacta, ICMP o TCP, puerto si corresponde y autorización. Los canales de un DVR no se convierten automáticamente en cámaras IP independientes.

Registrar un equipo no concede acceso de red. Se requieren tres decisiones independientes: autorización exacta del destino en el servidor, habilitación de la sucursal y habilitación del dispositivo con su método e intervalo. El control global mantiene su consentimiento persistente actual. No habilitar 65 sucursales en bloque.

## ICMP sin privilegios adicionales del backend

El sondeo genera un único eco IPv4 por comprobación, sin shell ni DNS, con timeout 1.500 ms y cancelación. Un error de herramienta o permisos es Sin verificar; una ausencia de respuesta ICMP no demuestra daño físico ni ausencia de todos los servicios.

El servidor tiene ping_group_range=1 0 y el ping del sistema usa cap_net_raw=ep. La unidad conserva NoNewPrivileges y CapabilityBoundingSet vacío. No se deben agregar capacidades al backend, quitar capacidades al ping del sistema ni abrir ICMP a cualquier destino para resolverlo.

La implementación contempla un helper propio en /opt/la-plata-it-monitor-pilot/tools/production-6518/icmp-ping, copia byte a byte aprobada, root-owned, sin capacidades de archivo y fijada por SHA-256. La prueba de eco se realiza solo contra una dirección ficticia dentro de un namespace privado, con permiso GID 988 establecido exclusivamente en ese namespace.

Antes de usar ICMP real, revisar y aprobar el permiso de sockets datagrama únicamente para el GID técnico 988, verificar que no incluya otras cuentas y planificar su persistencia/reversión. No se cambió ese parámetro del host en esta etapa. También hacen falta destinos icmpTargets exactos, reglas nftables limitadas y nueva aprobación de integridad. No ejecutar sysctl sobre el host como paso improvisado.

El perfil fija icmpExecution.binary, sha256 y groupId; los clientes no pueden modificar esos valores. La incorporación de un destino exige revisión del administrador del servidor. Mantener la lista vacía hasta disponer del inventario aprobado.

## ISAPI

El puerto 443 del DVR 65 continúa no disponible en la prueba acotada. No se enviaron credenciales. Mantener bloqueados autenticación, HDD, cámaras y grabaciones hasta validar HTTPS confiable u otro canal cifrado explícitamente aprobado con su implementación revisada. Una VPN o puente TLS propuestos no cuentan como solución instalada o validada. No bajar requisitos TLS ni habilitar HTTP autenticado para continuar.

## Verificación y parada

```bash
sudo systemctl status la-plata-it-monitor-pilot.service --no-pager
sudo systemctl is-enabled la-plata-it-monitor-pilot.service
sudo systemctl is-active la-plata-it-monitor-pilot-guard.timer
sudo systemctl is-active la-plata-it-monitor-pilot-backup.timer
sudo node /opt/la-plata-it-monitor-pilot/tools/production-6518/health.cjs
sudo node /opt/la-plata-it-monitor-pilot/tools/production-6518/authorization.cjs status
```

El panel consulta PostgreSQL cada 30 segundos; no sondea equipos al actualizarse. Las fechas de observaciones se muestran en Paraguay y los valores históricos no se presentan como video en vivo.

Para pausar nuevos despachos, usar Pausar programador con autorización administrativa. Para detener solo un equipo, deshabilitar su monitoreo. Ante un control crítico fallido, detener exclusivamente el servicio del monitor:

```bash
sudo systemctl stop la-plata-it-monitor-pilot.service
```

No volver a ejecutar los auxiliares de despliegue ni las pruebas nativas de esta carpeta como procedimiento de operación habitual: mutan únicamente el piloto bajo condiciones fijadas y son de una sola ejecución.

## Reversión

Conservar backups cifrados y claves fuera del repositorio. Una reversión de código debe ser compatible con el esquema 012 y conservar inventario, checks, incidencias y notificaciones. No bajar ni borrar tablas. El release anterior soporta el esquema ampliado mientras no se habiliten planes icmp_echo; para una reversión futura deshabilitar primero esos planes, sin borrar historial.

Los snapshots root-only rollback y rollback-r3 conservan archivos previos. No restaurar configuración sensible parcialmente: se deben cotejar manifiesto, enlace current, políticas y autorización de integridad como una sola revisión, con el backend detenido. Las reglas ajenas de nftables no se modifican. No retirar el helper mientras esté referenciado en el manifiesto activo.

La prueba nativa no cambia las rutas ni permisos ICMP del host; sus unidades transitorias y directorios temporales deben quedar eliminados. El servicio permanente continúa con el único DVR autorizado por TCP.