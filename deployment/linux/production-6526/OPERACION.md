Registro desde Windows: usar artifacts/LaPlataITMonitor-6529-registro.exe. El DVR01 ya esta registrado; no volver a crearlo. Ver [operacion y cierre actuales](../production-6529/vpn-discovery/INFORME.md).

Actualizacion 6.5.29: DVR65 diagnosticado realmente por VPN; cliente artifacts/LaPlataITMonitor-6529-vpn.exe. Las credenciales se configuran en el detalle del DVR, debajo de Verificar ahora, fuera de Editar dispositivo. Ver [operacion vigente](../production-6529/vpn/OPERACION.md) e [informe](../production-6529/INFORME.md).

Actualización 6.5.28: la aplicación Windows ya recupera la autorización con DPAPI automáticamente. No hace falta copiar la clave en cada sesión. Usar el [procedimiento actual](../production-6528/OPERACION.md). Las instrucciones siguientes se conservan como referencia del método temporal anterior.

# Operación del cliente 6.5.26

Abrir artifacts\LaPlataITMonitor-6526.exe y configurar https://10.0.111.140:9443 si aún no está guardado. El panel no requiere login interactivo. Las escrituras sí exigen autorización administrativa verificada por el backend.

Desde PowerShell, con el usuario Windows que recibió la clave:

```powershell
node 'C:\Proyectos\la-plata-it-monitor\deployment\linux\production-6526\admin-client.cjs' clipboard
```

Pegar en la autorización administrativa de Dispositivos. El ayudante no imprime el valor y la aplicación lo usa en memoria. Limpiar después el portapapeles:

```powershell
Set-Clipboard -Value ''
```

No ejecutar las funciones internas de carga para imprimir la clave. No compartir admin-key.dpapi ni copiar secretos al proyecto. La protección depende del usuario Windows y de su perfil DPAPI.

En Monitoreo, el único piloto está configurado con método TCP sin credenciales, intervalo 900 s, sucursal y dispositivo habilitados. Pausar el programador detiene nuevos despachos y conserva la intención en PostgreSQL. Deshabilitar un dispositivo permite detener solo ese destino. No seleccionar ISAPI hasta disponer de transporte cifrado y autorización server-side.

Cada alta de inventario debe revisarse antes de permitir conexiones. La interfaz no puede concederse permisos de red: nuevas IP/puertos requieren aprobación administrativa del servidor y revisión coherente del perfil, nftables y manifiesto. No editar reglas globales ni desactivar el guardián para incorporar destinos.

Comprobaciones de solo lectura en Ubuntu:

```bash
sudo systemctl status la-plata-it-monitor-pilot.service --no-pager
sudo systemctl is-enabled la-plata-it-monitor-pilot.service
sudo systemctl is-active la-plata-it-monitor-pilot-guard.timer
sudo systemctl is-active la-plata-it-monitor-pilot-backup.timer
sudo node /opt/la-plata-it-monitor-pilot/tools/production-6518/health.cjs
sudo node /opt/la-plata-it-monitor-pilot/tools/production-6518/authorization.cjs status
```

No ejecutar nuevamente server.py apply/queue, recovery.py ni test-native.cjs en producción: son operaciones ya completadas, algunas mutan el piloto. check-pilot.cjs consulta datos existentes y no inicia diagnósticos.

Ante una falla crítica, detener únicamente el backend propio:

```bash
sudo systemctl stop la-plata-it-monitor-pilot.service
```

Antes de reanudar, resolver el control fallido y verificar restauración, TLS, permisos e integridad. No borrar historial ni restaurar sobre una base existente sin aprobación y respaldo.