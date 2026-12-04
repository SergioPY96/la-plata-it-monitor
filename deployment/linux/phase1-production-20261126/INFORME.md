# Fase 1 en producción: instalación detenida antes de la pausa

**26/11/2026, Paraguay.** Autorización de instalación recibida. Se verificó el estado real del servidor y se generó un respaldo cifrado con el servicio existente. **No se aplicó la actualización ni la migración 020:** el verificador de restauración del paquete exacto ensayado no admite el volumen actual de historial.

## Resultado del preflight

Preflight: **26/11/26, 2:07:44 p. m.**, horario de Paraguay.

| Elemento | Resultado |
|---|---|
| Versión activa | 6.5.42-dev-reader, revisión 35 |
| Release activo conservado | 20261123T143130Z-82f6dd49 |
| Ledger | 19 migraciones; 019 sigue siendo la última |
| Inventario leído | 65 sucursales, 63 DVR, 64 equipos, 304 canales |
| Historial terminado | **1.092.636 checks** |
| Eventos de incidencia | 49.543 |
| Incidencias activas al preflight | 28 |
| Backend, red, guardián/timer y backup timer | Activos; backend sin reinicios registrados en el preflight |
| Guardián | ok=true; sin advertencias registradas |
| PostgreSQL | 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1) |

El baseline de release y hashes coincide con el paquete preparado. ZIP verificado: **6c59716162913c86a5f872061d394dd76525b66306659ae50259a33bb53a088e**; manifiesto: **46466dc1db1b00bd89d47134a70218aa989e4f0f8e22907cec6c29884ca2d310**. No se modificaron el ZIP, el verificador ni las migraciones para forzar compatibilidad.

## Bloqueo obligatorio

El restaurador incluido exige ’len(lines)<=100000’ para comparar íntegramente el historial de checks terminados y eventos. Además, su captura de salida está limitada a 32 MiB. Producción tiene 1.092.636 comprobaciones terminadas, por encima de esa capacidad. No es correcto recortar el historial, validar solamente las últimas filas, inventar un recibo o levantar el límite sin validar el cambio.

El ensayo integral del restaurador usó 6.300 checks ficticios. No cubrió este límite con el volumen real; la preparación quedó corta en esa validación. Las pruebas anteriores de esquema con más filas no sustituyen la validación de este verificador protegido concreto.

Se detuvo el despliegue **antes de transferir/aplicar el paquete, pausar el monitor o migrar**. No hizo falta ejecutar rollback: el release anterior continúa seleccionado y la base conserva 019. No se eliminó historial ni se alteró ninguna configuración de DVR, credencial o intervalo.

## Respaldo cifrado completado

- Verificación: **26/11/26, 2:33:46 p. m.**, Paraguay.
- Archivo en Ubuntu: ’/var/backups/la-plata-it-monitor-pilot/20261126T171138087Z-dd3a549d.dump.cms’.
- Formato: **CMS AES-256**; tamaño: **65.999.352 bytes**.
- SHA-256: **a560c9d63e17268495beac1c0f659da9cbfc5eac0d877f3aceab9426b250c440**.
- Estado posterior: HTTPS listo y programador ’active’; PID del backend conservado.
- **No se declara restauración verificada.** El hash de un archivo cifrado no prueba que su restauración cumpla todos los controles.

El primer comprobador consultó demasiado pronto el estado de la copia, porque el servicio es Type=exec y trabaja de forma asíncrona. Falló ese comprobador, no se confirmó un fallo del servicio. La segunda consulta esperó/verificó la copia ya iniciada, sin lanzar otra. La herramienta de backup existente y su protección no se modificaron. No se copiaron claves ni el respaldo operativo al repositorio; solo sus metadatos y hash.

## Sucursal 28

Dispositivo observado: **36**. Diagnóstico general configurado a **900 segundos**; reloj observado aproximadamente cada cinco minutos. Las 12 últimas filas consultadas son ’unverifiable’, con ’reason=authentication_cooldown’, ’status=unknown’ y sin métricas explícitas de consulta física o respuesta autenticada.

La última de esas filas es del **26/11/26, 2:06:23 p. m.**. El resultado de agenda antiguo ’completed’ no acredita una lectura válida. **No se confirmó recuperación ni nueva consulta real.** No se forzó un diagnóstico manual ni se modificaron credenciales. La corrección prevista de Fase 1 sigue pendiente de instalarse.

## Observación de 24 horas

| Campo | Estado |
|---|---|
| Inicio posterior a Fase 1 | **No iniciado** |
| Cierre previsto | No fijado; será inicio efectivo +24 horas tras una instalación satisfactoria |
| Recopilación postdespliegue automatizada | **No** |
| Motivo | Fase 1 no se desplegó; no confundir el monitoreo existente con una observación de la versión nueva |

No se instalaron unidades de observación ni nuevos workers. La futura ventana deberá medir el retraso por tipo, duplicados de token/solapamientos, leases vencidos y recuperación, conexiones/pool PostgreSQL y la secuencia de consultas/omisiones/última lectura válida del DVR 28, manteniendo los intervalos actuales.

## Ajuste necesario antes de reintentar

Preparar y ensayar un verificador de restauración con comparación completa por lotes/streaming: memoria y salida acotadas, clúster aislado, todos los checks/eventos archivados conservados, claves fuera del informe y sin truncar datos. Probarlo con más de 1.092.636 registros y fallos controlados. Cualquier revisión deberá generar su nueva identidad/hashes y evidencia; no modificar el paquete ya aprobado sobre el servidor.

Después se podrá repetir el preflight, la restauración del respaldo operativo concreto y la actualización protegida. El actualizador 019→020 y el procedimiento de reversión conservando 020 permanecen preparados; no se ejecutaron en producción durante este intento.

**Estado final:** versión 6.5.42-dev-reader, release 20261123T143130Z-82f6dd49, backend sin pausa y HTTPS/programador listos según BACKUP.json. Windows r4 e intervalos intactos. Sin push, sondeos de 60 segundos ni confirmaciones rápidas.
