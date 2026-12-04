# Etapa 6.5.42 — Detección de errores HDD

Fecha de preparación: 11/11/2026.

## Resultado

Se implementó detección de eventos de lectura/escritura y fallas HDD Hikvision en el backend. El sondeo utiliza `ISAPI/ContentMgmt/logSearch` con una consulta de solo lectura, ventana limitada a 24 horas, máximo de 100 resultados y una página. No descarga grabaciones ni cambia la configuración del DVR.

Los eventos reconocidos generan una sola incidencia por evidencia, incluso cuando la respuesta de estado HDD indique `ok`. Respuestas no compatibles, incompletas o no interpretables quedan como **No verificable**; nunca se toman como prueba de salud ni como falla física. Un estado `ok` por sí solo no resuelve una incidencia: se exige un evento de recuperación compatible y correlacionado al tipo de error/disco, seguido de dos lecturas HDD saludables. El historial conserva huellas y datos normalizados; no se persiste el registro bruto del DVR.

La consulta usa el transporte y la autorización existentes. Para cada solicitud automática se vuelven a validar el permiso global, el dispositivo registrado, el destino aprobado y las credenciales cifradas. No se añadieron sucursales, dispositivos ni tareas de monitoreo.

## Persistencia

Se agregó la migración `019_dvr_hdd_event_evidence.sql` para conservar evidencia normalizada y deduplicada, asociada a comprobaciones e incidencias. SHA-256 de la migración: `28e230e34ebf112a86b86356a09a41e751af037a41b23b135cef4de83805736e`.

La migración está incluida en el paquete, pero no se aplicó en Ubuntu ni en ninguna base operativa.

## Actualizador y pruebas aisladas

Se agregó `updater.cjs` y `UPDATE.md`. El contrato acepta únicamente perfil 6.5.18, historial 001–018 con checksums exactos y la migración 019 esperada. Rechaza discrepancias en atestaciones, configuración, inventario, credenciales, monitoreo o historial. El flujo exige comprobar backup/restauración antes de parar, aplica 019, conmuta el release atómicamente y ante fallo revierte solo código, dejando la migración aditiva.

La prueba de integración usó un PostgreSQL temporal independiente y datos ficticios: dump custom real con `pg_dump`, restauración a una segunda base temporal con `pg_restore`, comparación de huellas de inventario/credenciales cifradas/historial/monitoreo, migración 018→019 y rollback simulado de release. Aprobó 4/4 pruebas. `updater.test.cjs` aprobó 7/7 y las pruebas de diagnóstico de escritorio 12/12.

- `npm test`: 333 aprobadas, 0 fallidas y 29 omitidas por requerir entornos opt-in/nativos.
- `npm run desktop:test`: 156 aprobadas, 0 fallidas y 1 omitida.
- Pruebas integrales con PostgreSQL temporal y dispositivos simulados: 24/24 aprobadas. Incluyeron eventos HDD intermitentes con `status=ok`, deduplicación, resolución correlacionada, fallos ISAPI y simulación de 65 sucursales con concurrencia limitada.
- Reemplazo integral navegador Edge → Express → PostgreSQL temporal: 175/175 aprobadas. No se usó la base operativa.
- `npm run desktop:build`: instalador Tauri x64 NSIS generado correctamente.
- Paquete Linux: 890 archivos declarados y verificados; SHA de cada archivo del release coincide y no contiene secretos, UI ni tests.

Todas las pruebas de diagnóstico usaron respuestas simuladas. No se consultó el DVR 08 ni ningún otro equipo real.

## Artefactos

- Paquete Linux con actualizador/expediente: `artifacts/la-plata-linux-6542-r3.zip`
- SHA-256 ZIP: `ada63fb379eb577548946f861e5c95f0e5af78b0ce331d421741dae258a21bd3`
- Instalador Windows: `artifacts/LaPlataITMonitor-6542.exe`
- SHA-256 instalador: `24fee595bb7bd44058e68efecc3667ee1d0ada624a5211564720d7748dd9c311`

Los archivos `.sha256` correspondientes quedan junto a cada artefacto. El manifiesto marca el paquete como etapa 6.5.42, requiere 6.5.41 y mantiene `monitoringDefaultsChanged=false`.

## Estado de Ubuntu y seguridad de actualización

El 11/11/2026 se estableció SSH y se completó una inspección de solo lectura. No se modificaron archivos, base de datos, unidades ni procesos del servidor.

La instancia encontrada ejecuta `la-plata-it-monitor-pilot.service`, habilitada y activa; Node.js 24.18.1 y PostgreSQL 16 aceptan conexiones. La unidad arranca el wrapper externo `tools/production-6518/entry.cjs` y la versión actual del backend reside bajo `/opt/la-plata-it-monitor-pilot/current`. La base del piloto tiene las migraciones hasta 018. La consulta de conteos encontró 24 dispositivos habilitados, por lo que se preservó el servicio activo.

El mecanismo existente impide esta actualización: `profile/manage.cjs update` exige que `schemaHash` y `toolingHash` del nuevo paquete coincidan con los instalados, y exige servicio detenido y deshabilitado. La migración 019 cambia el esquema. Además, el ZIP 6.5.42 original contiene un manifiesto genérico, no el bundle de perfil 6.5.18 que `L.verifyBundle` acepta. Se preparó un contrato y se probó el flujo en simulación; sin embargo, r3 declara expresamente que **no incluye el adaptador Linux root de producción**. No se forzó el manager, no se apagó el monitoreo y no se ejecutó una migración manual.

Por este bloqueo, el backend Ubuntu todavía no contiene el código HDD 6.5.42 ni la migración 019. No se instaló el cliente Windows 6.5.42 ni se cambió el acceso directo: el backend aún no expone esa funcionalidad. La validación con el DVR 08 sigue pendiente.

### Paso requerido antes del próximo intento

El respaldo/restauración de fixture de PostgreSQL sí se probó, pero **no** se validó el backup cifrado real de Ubuntu. Para declarar seguro el cambio futuro falta implementar y probar el adaptador root de Linux contra el tooling y atestación instalados; verificar acceso al rol migrador y rollback que el guardián 6.5.18 acepte; ensayar restauración aislada del backup cifrado real; y ejecutar la prueba nativa de unidad/HTTPS/timers en un clon de producción. Hasta entonces, la actualización real **no está aprobada**.

No añadir sucursales ni dispositivos durante esta entrega. Si `logSearch` no es soportado o su resultado es incompleto, conservar **No verificable**; no inferir salud del HDD.
