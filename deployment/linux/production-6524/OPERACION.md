# Operacion persistente 6.5.24

La autorizacion de operacion del backend es persistente, revocable y exclusiva de root. No habilita el programador, sucursales, dispositivos ni transporte al DVR. La politica v2 no contiene expiresAt. Las autorizaciones temporales v1 siguen caducando; no se convierten silenciosamente.

## Cambios criticos

La aprobacion queda vinculada por SHA-256 al manifiesto completo de herramientas/aplicacion, configuracion, secretos, certificados y unidades propias. Un cambio critico requiere una ventana administrativa: detener backend y guard.timer, realizar el cambio autorizado, verificarlo y conceder nueva revision. No se aprueba desde el cliente, variables de entorno, parametros URL ni almacenamiento local.

```bash
sudo systemctl stop la-plata-it-monitor-pilot.service la-plata-it-monitor-pilot-guard.timer
sudo /usr/bin/node /opt/la-plata-it-monitor-pilot/tools/production-6518/authorization.cjs grant --confirm=AUTHORIZE_PERSISTENT_BACKEND --reference=CAMBIO_APROBADO_IDENTIFICABLE
sudo systemctl start la-plata-it-monitor-pilot.service
sudo /usr/bin/node /opt/la-plata-it-monitor-pilot/tools/production-6518/health.cjs
```

Estado y revocacion explicita:

```bash
sudo /usr/bin/node /opt/la-plata-it-monitor-pilot/tools/production-6518/authorization.cjs status
sudo /usr/bin/node /opt/la-plata-it-monitor-pilot/tools/production-6518/authorization.cjs revoke --confirm=REVOKE_BACKEND_OPERATION --reference=INCIDENTE_O_RETIRO_APROBADO
```

La revocacion invalida ambas politicas y provoca la parada del backend mediante el guardian. El arranque queda bloqueado aunque systemd permanezca habilitado. Ante error administrativo durante la revocacion, se detiene y deshabilita exclusivamente el backend. No borrar el archivo de bloqueo para forzar una operacion: investigar primero un posible cambio incompleto.

## Vigilancia continua

Se conservan guardia cada 60 s, atestacion maxima 120 s, validacion de TLS y claves, nftables, identidad del usuario, cgroups, PostgreSQL, permisos y umbrales de almacenamiento. Integridad de todos los archivos desplegados y vinculo a configuracion critica se comprueban antes de permitir funcionamiento. La falta de requisitos detiene exclusivamente el piloto.

Persistencia administrativa no equivale a certificados perpetuos: el certificado actual vence el 04/12/2026 y debe renovarse de forma controlada. PostgreSQL, secretos, espacio insuficiente, nftables o limites invalidos siguen siendo motivos de bloqueo.

## Respaldos y recursos

Temporizador propio diario 02:30 (hora del servidor), desfase aleatorio hasta 10 min, persistente, servicio cifrado existente. Limites actuales: 30 min, archivo maximo 8 GiB, reserva minima 12 GiB y umbral de respaldos 17 GiB. No existe borrado automatico ni cuotas duras de directorio. Revisar crecimiento y copiar los respaldos a destino externo aprobado antes de alcanzar umbrales. No borrar copias anteriores por esta etapa.

Conservar limite agregado de slice CPU 50%, MemoryHigh 512 MiB, MemoryMax 768 MiB, TasksMax 192; backend CPU 25%, RAM 256/512 MiB y TasksMax 128. I/O en dispositivo 8:0 con limites heredados. PostgreSQL no recibe limites nuevos. El crecimiento de base/WAL se vigila; no se declara acotado mediante cuotas inexistentes.

## Alcance y ampliacion

La instancia desplegada conserva el perfil manual limitado al DVR 65: global y dispositivos deshabilitados, transporte bloqueado y SQL restrictivo. Las simulaciones de 65 sucursales demuestran capacidad funcional del motor general, no autorizan conectar las redes reales ni convierten el perfil piloto en produccion ampliada. Primero aprobar transporte cifrado, rutas, capacidad, perfil y destinos; despues incorporar equipos en lotes pequenos. Otros tipos disponen de sondas livianas modulares, no de todos los diagnosticos especificos de cada fabricante.

## Recuperacion y reversion

Antes de cualquier reversion detener exclusivamente backend, guard.timer, backup.timer y backup.service. Mantener nftables y PostgreSQL. El inventario root de rollback en validation-6524/ROLLBACK.json identifica cada archivo previo, propietario, modo y SHA; sus copias estan en rollback/. Restaurar solo esos archivos, eliminando unicamente archivos nuevos registrados como inexistentes y el enlace del nuevo backup.timer. Ejecutar daemon-reload, verificar unidades/manifiesto y volver a validar seguridad antes de arrancar. La politica v1 restaurada tiene su vencimiento original: si ya vencio, dejar detenido y obtener una aprobacion valida. Nunca prolongar el plazo o eliminar la guardia para forzar el arranque.

La base, claves, certificados, respaldos e historial no se revierten ni se borran. El backup diario puede detenerse/deshabilitarse independientemente con systemctl. Ningun procedimiento debe reiniciar Ubuntu, PostgreSQL, Nginx o servicios de Soporte IT por esta etapa.
