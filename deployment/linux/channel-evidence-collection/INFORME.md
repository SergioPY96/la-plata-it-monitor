# Validación y recopilación controlada de evidencia ISAPI

**Actualización 20/11/2026:** captura finalizada y desactivada automáticamente; 87 registros de 62/63 DVR. Análisis completo en [ANALISIS-FINAL.md](ANALISIS-FINAL.md). Hay 10 candidatos (6 PAL y 4 Lite), sin modificar ni desplegar el parser. El texto siguiente conserva el informe del 19/11 y su estado en aquel momento.

19/11/2026. **Despliegue validado y captura en curso. El análisis final todavía no está completado.**

## Estado verificado

Se desplegó `6.5.42-channel-evidence`, revisión 30, release `20261119T181852Z-f62585e1`, reutilizando las primitivas de actualización del perfil 6.5.18, su integridad, respaldo cifrado, autorización persistente y guardián. El esquema sigue en 019: no hubo migraciones.

El recolector estuvo inicialmente deshabilitado, comprobado por HTTPS a las 18:20:14 UTC. Luego se autorizó una ventana absoluta de siete horas: **19/11/2026 15:27:46 a 22:27:46 de Paraguay**, equivalente a 18:27:46 UTC → 20/11 01:27:46 UTC. La fecha no se extiende al reiniciar.

Backend, guardián periódico, respaldo periódico y supervisor temporal quedaron activos. HTTPS valida la CA y la identidad del servidor; el programador continúa activo. No se cambiaron intervalos, autorizaciones de destinos, nftables ni configuraciones de los DVR. No se actualizó Windows: la captura es del backend.

La evidencia verificable de esta entrega está en `EVIDENCIA-VALIDACION.json`. Es una instantánea, no una lectura en vivo.

## Pruebas

| Validación | Resultado |
| --- | --- |
| Suite backend local | 453 aprobadas, 0 fallos; 37 omitidas por condiciones de plataforma/integración |
| Pruebas críticas locales del recolector, transporte protegido y configuración | 19 aprobadas |
| Ubuntu, Node.js 24 y PostgreSQL 16 temporal | 72 aprobadas, 0 fallos, 0 omitidas |
| Supervisor protegido, exportación, análisis y rechazo de transferencia corrupta | 8 aprobadas en Windows; las primeras 6 también ejecutadas en Ubuntu |
| Perfil protegido instalado | Transporte verificado por SHA-256 y usado en las pruebas, sin modificar sus políticas |
| Comparación de comportamiento | Las pruebas conservan las llamadas y estados operativos; la captura no inicia consultas ISAPI |

La ejecución nativa utilizó un clúster PostgreSQL temporal con red privada, rutas operativas inaccesibles, límites de CPU/RAM/I/O y limpieza verificada. El único caso excluido de ese paquete nativo es la prueba SCM/PowerShell exclusiva de Windows; no se omitieron pruebas Linux pertinentes.

## Incidente de activación y corrección

La primera activación temporal cambió dos variables de configuración, pero no renovó la atestación que protege el hash de `backend.env`. El guardián bloqueó correctamente el servicio. La recuperación también necesitaba esperar la disponibilidad HTTPS después del arranque. No fue una falla del parser ni del DVR.

Se restauraron los bytes originales de configuración, se recuperó el backend y se confirmó su salud. El intento fallido se conservó protegido en el servidor. Se corrigió exclusivamente el supervisor: detener temporalmente el guardián periódico y el backend, realizar el cambio autorizado, usar `authorization.cjs grant`, arrancar con el guardián existente y esperar HTTPS/programador mediante reintentos limitados. La misma secuencia se aplica al desactivar/restaurar. Se agregaron pruebas del orden de operaciones y de rechazo de autorizaciones fallidas. No se debilitó el guardián.

Hubo una interrupción controlada durante la recuperación; no se afirma continuidad sin interrupciones. No se perdieron registros históricos ni se modificaron configuraciones de equipos.

## Captura y seguridad

- Solo observa la respuesta moderna que un diagnóstico automático ya iba a obtener. No fuerza reevaluaciones, borra cachés ni agrega endpoints.
- Búfer del backend exclusivamente en RAM: 256 registros, 1 MiB serializado, retención 24 horas, 8 KiB por registro; análisis acotado a 16 KiB de entrada y 32 muestras.
- Guarda listas permitidas de modelos, firmware, raíces, tipos y flags. Usa seudónimos HMAC efímeros. No guarda cuerpos completos, IP, seriales, nombres, credenciales, tokens, cabeceras ni URI.
- La API administrativa es de lectura, requiere autorización, HTTPS y acceso existente. No acepta destinos ni órdenes de diagnóstico.
- El supervisor consulta esa API y, solo al obtener evidencia nueva, puede asociarla con el diagnóstico ya guardado si sus timestamps difieren menos de 30 segundos. No consulta los DVR.
- La exportación añade hasta 63 GET administrativos por minuto al propio backend (aproximadamente 1,05/s), más lecturas puntuales de resultados guardados cuando aparecen muestras. No son consultas ISAPI. El endpoint de evidencia no consulta PostgreSQL; el emparejamiento sí puede leer resultados existentes. Esta carga debe distinguirse de las cero solicitudes adicionales a los equipos.
- Exporta instantáneas anonimizadas limitadas a un archivo protegido, sin acumulación ilimitada de versiones. Son exportaciones autorizadas para conservar el informe ante un reinicio; no constituyen persistencia del búfer operativo en PostgreSQL.
- El supervisor tiene CPU 10%, RAM 128 MiB, sin swap, 32 tareas, I/O limitado, protección de sistema y permisos root acotados para renovar la autorización de su propia configuración.
- Al finalizar, restaura la configuración anterior, renueva su autorización por el mecanismo existente, verifica el backend y confirma que el recolector quedó deshabilitado. Ante una falla intenta recuperar la configuración; si no puede validar seguridad/salud, detiene exclusivamente el piloto.

Los archivos originales de secretos permanecen en Ubuntu. La copia de recuperación de `backend.env` es root-only en el directorio administrativo y no debe copiarse al repositorio ni al informe.

## Primeras observaciones: todavía preliminares

La instantánea de las 18:30 UTC contiene dos respuestas, de dos equipos. No permite extrapolar a los 63 DVR ni a los 69 canales de referencia.

| Modelo / firmware | Evidencia obtenida | Interpretación limitada |
| --- | --- | --- |
| DS-7104HGHI-M1/T / V4.83.600 | HTTP 200 JSON, raíz `ChanStatusList`, muestras `ChanStatus`, numeración 1–4, flags numéricos | La envoltura difiere del arreglo `ChanStatus` de primer nivel que espera el parser actual. Cuatro correspondencias con señal legacy conocida; todavía no valida todas las situaciones. |
| DS-7108HGHI-M1 / V4.83.610 | Misma envoltura, numeración 1–8, seis canales PAL desconocidos emparejados y dos estados conocidos concordantes | Esos seis canales son candidatos a estudiar mediante la respuesta moderna existente. No se reclasificaron ni se consideran señal confirmada. |

La revisión de `modernChannels()` confirma que el contrato actual exige `data.ChanStatus` como arreglo de primer nivel. La envoltura observada explica el rechazo estructural de estas dos muestras. No demuestra que todos los equipos desconocidos respondan igual ni que los bits de todos los firmwares compartan semántica.

La siguiente mejora potencial es una normalización restringida de envolturas y tipos por perfil, con correspondencia de canales completa y validación contra pérdida de señal y recuperación ya conocidas. **Su costo potencial es cero solicitudes adicionales**, al reutilizar la respuesta obtenida. No se implementará hasta revisar la captura completa y sus conflictos. PAL y Lite continúan sin ser prueba suficiente de señal por sí mismos.

## Cierre y archivos finales

En Ubuntu, el supervisor temporal es `laplata-channel-evidence-20261119.service`; no se habilita al inicio del sistema. Los archivos están en `/var/lib/la-plata-it-monitor-pilot/channel-evidence-validation/`, accesibles solo por root.

- `CAPTURE.json`: última exportación anonimizada, cobertura y categorías.
- `CAPTURE-FINAL.json`: solo existe tras desactivar el recolector, restaurar configuración y comprobar salud.
- `INFORME-CAPTURA.md`: resumen generado al cerrar.
- `CAPTURE-STOPPED.json`: recuperación por error, cuando corresponde.

Se inició una transferencia SSH autenticada de espera para traer únicamente las exportaciones anonimizadas. Si Windows y la conexión permanecen disponibles, `finish-local.cjs` verificará el SHA-256 y generará `FINAL-ANONYMIZED.json` e `INFORME-FINAL.md` en esta carpeta. Si la conexión se corta, el cierre del recolector sigue en Ubuntu; habrá que recuperar esos archivos posteriormente. No se declara una entrega final antes de contar con ese recibo.

Un reinicio de Ubuntu elimina el búfer RAM y la unidad transitoria; se conserva la última exportación protegida. La caducidad absoluta impide extender la captura, pero en ese caso es necesario revisar y restaurar la configuración atestada con el procedimiento autorizado antes de declarar el cierre completo. No se promete captura continua ni recibo final ante un corte de energía.

Comprobaciones de lectura en Ubuntu:

```bash
sudo systemctl is-active la-plata-it-monitor-pilot.service la-plata-it-monitor-pilot-guard.timer
sudo systemctl show laplata-channel-evidence-20261119.service -p ActiveState -p Result
sudo node /opt/la-plata-it-monitor-pilot/tools/production-6518/health.cjs
sudo cat /var/lib/la-plata-it-monitor-pilot/channel-evidence-validation/CAPTURE-FINAL.json
```

No mostrar `backend.env`, `operator.json` ni el contenido del directorio administrativo.

## Reversión

Para interrumpir la captura anticipadamente, detener su unidad temporal y comprobar el recibo de recuperación/desactivación y HTTPS antes de continuar. No matar procesos ni editar flags manualmente, porque la configuración está atestada.

La reversión del código está preparada en `promote.cjs`, con confirmación explícita `ROLLBACK_CHANNEL_EVIDENCE`. Reutiliza el manifest y release anteriores, verifica hashes/protecciones, conserva el esquema 019 y emplea la autorización existente. Solo debe ejecutarse con la configuración restaurada y la integridad comprobada; ante diferencias no previstas, se detiene sin forzar. El respaldo cifrado verificado y la versión anterior se conservaron.

## Pendientes reales

Completar la ventana natural, confirmar la desactivación final y revisar cobertura por modelo/firmware, PAL/Lite, concordancias y conflictos. El número de canales realmente solucionables sigue pendiente: una respuesta HTTP 200 o un flag aislado no permite declarar recuperados los 69 canales. No se implementaron nuevos métodos, no hubo reclasificaciones, migraciones ni push.
