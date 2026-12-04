# Operación — autorización administrativa 6.5.28

Abrir **C:\Proyectos\la-plata-it-monitor\artifacts\LaPlataITMonitor-6528.exe**. Servidor: **https://10.0.111.140:9443**.

El panel abre sin usuario y contraseña. En este usuario Windows la autorización ya quedó preparada y probada: al volver a abrir la aplicación se recupera automáticamente. **No hace falta ejecutar admin-client.cjs ni usar el portapapeles.**

## Autorizar, comprobar y revocar

En Dispositivos → Administración del inventario:

- **Autorizar este equipo · 30 días:** acción explícita inicial o posterior a un vencimiento. Tauri lee la clave administrativa cifrada desde la ubicación real de Documentos del usuario, incluida una carpeta UNC, y la usa exclusivamente en el proceso nativo para solicitar una autorización al servidor.
- **Comprobar autorización:** recupera la autorización guardada y solicita una sesión corta, sin volver a copiar una clave ni ejecutar un diagnóstico de dispositivos.
- **Revocar este equipo:** revoca la autorización en PostgreSQL, invalida todas sus sesiones y elimina la autorización local. Requiere conexión con el servidor. Si no puede confirmarse la revocación, se informa el error y no se afirma que terminó.
- **Cerrar autorización:** cierra únicamente la autorización de la ventana actual. Para impedir su reutilización al abrir otra vez, utilizar Revocar este equipo.

El formulario temporal avanzado se conserva como compatibilidad de emergencia; no es el procedimiento habitual del cliente Windows.

## Duración y almacenamiento

La autorización del equipo tiene un plazo fijo de **30 días**, impuesto por el servidor. Las sesiones duran **15 minutos** y se renuevan cada 12 minutos mientras la aplicación está abierta y la autorización sigue vigente. La renovación de sesión no amplía los 30 días. Un rechazo por vencimiento o revocación nunca genera una autorización principal nueva automáticamente.

Windows guarda **authorization.dpapi** y **server.dpapi** en la carpeta local de datos de la aplicación, subcarpeta administration. DPAPI utiliza CurrentUser y la carpeta tiene ACL limitada al usuario y SYSTEM. El permiso reutilizable se guarda localmente, por lo que las aperturas posteriores no dependen de que Documentos redirigidos esté disponible.

La clave administrativa principal original permanece cifrada en Documentos. No se incorpora al ejecutable ni a JavaScript. La autorización de larga duración tampoco se entrega a JavaScript: la interfaz solo recibe la sesión corta en memoria. No se guardan tokens en localStorage/sessionStorage, archivos del proyecto, parámetros de procesos, registros ni informes.

El servidor guarda hashes de tokens y auditoría de autorización, emisión de sesiones y revocación. Cada operación administrativa comprueba la vigencia y la revocación en PostgreSQL. Cambiar la clave principal del servidor invalida las autorizaciones emitidas por la anterior después de aplicar el cambio de forma segura.

La autorización queda vinculada al origen HTTPS aprovisionado en server.dpapi. Cambiar la URL visible no permite enviar la clave a otro servidor. Para otro servidor o usuario Windows, solicitar un aprovisionamiento administrativo; no editar el archivo cifrado ni copiarlo entre perfiles.

## Equipos habilitados

| Equipo | IP / puerto | Método | Intervalo |
| --- | --- | --- | --- |
| DVR 65, ID 1 | 172.168.165.8:80 | Disponibilidad TCP | 15 minutos |
| Computadora 65, ID 4 | 172.168.165.6:5900 | Disponibilidad TCP | 15 minutos |

El puerto 5900 se comprueba sin inicio de sesión VNC y sin enviar datos de aplicación ni credenciales. Una conexión TCP no prueba métricas del sistema operativo, HDD, cámaras ni grabaciones. El permiso del servidor se restringió al ID/IP/puerto indicados. Cambiar la IP o puerto requiere nueva revisión; registrar un equipo no autoriza destinos arbitrarios.

ISAPI del DVR continúa bloqueado hasta validar un canal cifrado. La autorización administrativa simplificada no elimina las protecciones de transporte ni SSRF.

## Revocación y recuperación administrativa

La revocación del cliente no pausa el monitoreo en Ubuntu. El programador y los permisos por sucursal/dispositivo son independientes de la autorización de la ventana Windows.

Una revocación también puede ejecutarse desde la administración del servidor mediante POST /api/admin/authorizations/:id/revoke con la autorización principal, HTTPS y confirmación REVOKE_WINDOWS_CLIENT. La lista administrativa omite tokens y hashes. No pasar la clave por argumentos de consola ni dejarla en scripts.

Ante compromiso de la clave principal o del perfil Windows, revocar solo una autorización no reemplaza la rotación de la clave principal y la revisión de accesos del equipo. El poseedor legítimo de la clave principal puede autorizar un cliente nuevamente mediante una acción explícita.

Antes de restaurar una base, hacerlo en una copia independiente y utilizar RESTORE-SAFETY.sql para pausar el monitoreo y revocar autorizaciones restauradas: un respaldo antiguo no debe reactivar permisos revocados después del respaldo. El script rechaza el nombre de la base piloto activa y no se ejecutó contra ella.

## Comprobaciones del servidor

```bash
sudo systemctl status la-plata-it-monitor-pilot.service --no-pager
sudo systemctl is-active la-plata-it-monitor-pilot-guard.timer
sudo systemctl is-active la-plata-it-monitor-pilot-backup.timer
sudo node /opt/la-plata-it-monitor-pilot/tools/production-6518/health.cjs
```

Para pausar sondeos, usar Pausar programador desde la aplicación. Ante una falla crítica detener solo el servicio del monitor. No omitir el guardián, TLS, permisos o la revisión de integridad para reanudar.

No ejecutar nuevamente server.py, server-attempt1.py ni native.py: son auxiliares de una sola ejecución, con destinos y huellas fijados para esta etapa. La reversión requiere coherencia entre release, manifiesto, permisos y autorización de integridad; mantener esquema 013 y datos históricos, sin migraciones destructivas.