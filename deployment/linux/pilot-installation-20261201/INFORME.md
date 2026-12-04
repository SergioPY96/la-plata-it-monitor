# Instalación del componente CAS y preparación del piloto 01/03

## Dictamen

**Componente instalado y verificado en Ubuntu. Observador instalado, preparado, detenido y con timer deshabilitado. Piloto NO activado.** Se puede solicitar autorización para el piloto de 24 horas, tras revalidar el estado al elegir su inicio. No hay inicio ni cierre de ventana asignados.

Cierre técnico: 1/12/26, 9:00:21 a. m., Paraguay. La comprobación de estabilización más reciente es 1/12/26, 8:58:43 a. m.. No representa una observación productiva de 24 horas ni autoriza una ampliación global.

## Versión y procedencia

| Componente | Resultado |
|---|---|
| Versión de paquete backend | 6.5.42-pilot-cas-backup-stream-20261130-r4 |
| Stage / release activo | 6.5.42-pilot-cas / 20261201T114325Z-99deeb1d |
| Release anterior conservado | 20261130T200922Z-8a63665d |
| PostgreSQL | 16.15; esquema 020; cero migraciones ejecutadas |
| Tooling de respaldo | eecbb6d4a9c02556729915bc5065f972a5b5914ccf99062b0e56090c6e7b1840; streaming conservado |
| ZIP ensayado | la-plata-linux-backup-stream-20261130-r4.zip |
| SHA-256 ZIP completo | e47b3f1bcf6a2a4aae6482971a04fa467a34eac446adde7c5d737a595ddddbbd |
| SHA-256 manifiesto CAS | 5d61c9af3d7cf7ffc35359df4e95cec51ac189dd49b9607f0217f2b9a81c3ddc |
| Observador | pilot-observer-0103-20261130-r3 |
| SHA-256 ZIP observador | bada4ba9bd913edcb645dfe545f24765e709e37122cf00a98a8cc77c9e8e027c |
| SHA-256 manifiesto observador | b151c27dfe6cd9f68ecd7e4e56d1b1450ac7f377fb9318089d0ec5b103772827 |

Se utilizó el componente CAS anidado del r4 exacto ensayado, compatible con el tooling corregido. El paquete CAS original del 28/11 esperaba el tooling antiguo; se conservó sin editar. Los tres archivos funcionales de CAS del r4 coinciden byte a byte con el original aprobado; el r4 incorpora la sucesión del tooling y el verificador/restaurador acotados ya ensayados. El observador r3 original permanece sin repaquetar: su referencia al ZIP CAS original se conserva como procedencia y la compatibilidad funcional se verifica por hashes, no cambiando manifiestos históricos.

Se verificaron el ZIP, los 915 archivos declarados y el manifiesto exterior (916 archivos en total), payload CAS, 20 checksums de migraciones, pruebas nativas auténticas y el baseline real. El actualizador volvió a exigir sus controles internos de integridad, restauración y recibo nativo al ejecutar apply. No se fabricaron aprobaciones ni se cambiaron fechas de recibos.

## Acciones reales y pausa

1. Precheck SSH/sudo, host verificado: Ubuntu 24.04, Node 24.18.1, PostgreSQL 16, guardián conforme, HTTPS y scheduler activos, 63 DVR y 304 canales. Copia nocturna del 01/12 verificada por SHA-256.
2. Se conservó el workspace preparado y su recibo de restauración real del 30/11, todavía vigente. Coincidían deployment y toda la configuración, por lo que no se reemplazó esa evidencia ni se repitió innecesariamente la restauración.
3. Se generó además un respaldo previo nuevo mediante el servicio corregido, sin detener el monitor. Archivo `/var/backups/la-plata-it-monitor-pilot/20261201T114048745Z-91db1f0b.dump.cms`; 103412828 bytes; SHA-256 **5a88cd6c0caf47803f4a6456487a9fd70982b77a0d6be8525ebaaa97a0140170**, coincidente con metadata.
4. Se ejecutó la CLI protegida `cas/code-update.cjs apply --manifest-sha256=5d61c9af3d7cf7ffc35359df4e95cec51ac189dd49b9607f0217f2b9a81c3ddc --confirm=CODE_ONLY_KEEP_020`. Coordinó parada ordenada, guardián/timers propios, publicación de release, autorización persistente y arranque. Su reversión automática quedó disponible, pero no fue necesaria.
5. Servicio nuevamente activo tras **38.987 s** desde la primera observación de parada; verificación HTTPS terminada antes de **46.294 s**. CLI completa: 48.403 s. No se detuvo PostgreSQL ni se reinició Ubuntu: no fue necesario.
6. Se instaló el observador r3 con el instalador probado, sustituyendo únicamente sus parámetros de laboratorio/archivo por modo producción y ruta protegida. Plantilla intacta; hashes de plantilla y renderizado en OBSERVER-INSTALL.json. Configuración vinculada al release nuevo y baseline actualizado.
7. Validación API, rechazo de precondiciones, contrato r5, guardián, programador, tablas/configuración, sandbox declarativo y bloqueo de activación comprobados. Todas las 64 configuraciones —63 DVR y una computadora— coinciden con las anteriores.

El respaldo nuevo de esta fase **no se declara restaurado**. La evidencia exhaustiva reutilizada por el actualizador está vinculada al CMS `20261130T201059648Z-b0890956.dump.cms`, SHA-256 `ef73db4ea6ff4c07d8de4b40435e8482779dea6b8455b323ec1f0090f7a93e10`: dos restauraciones, 33 tablas y todas sus 1.679.910 filas, sin muestreo. Esa evidencia seguía vigente y pasó el gate original; no se compara contra una base operativa que continúa cambiando. El nuevo CMS añade una copia más reciente conservada antes de la pausa.

Para la ejecución nueva el servicio mantuvo MemoryMax=192 MiB y terminó con Result=success/ExecMainStatus=0. systemd ya no exponía MemoryPeak al consultar tras su salida y el journal no conservó ese contador; se registra como **no disponible**, no se inventa una cifra. La medición real de 128,1 MiB del ensayo anterior permanece diferenciada.

## Verificaciones de API y seguridad

| Prueba real | DVR 01 / ID 5 | DVR 03 / ID 11 |
|---|---|---|
| GET configuración condicional | HTTP 200, ETag fuerte | HTTP 200, ETag fuerte |
| Protocolo | atomic-if-match-v1 | atomic-if-match-v1 |
| If-Match obsoleto | HTTP 412 | HTTP 412 |
| If-Match ausente | HTTP 428 | HTTP 428 |
| Versión antes/después | Idéntica | Idéntica |
| GET legacy utilizado por r5 | HTTP 200 | HTTP 200 |
| Intervalo final | 900 s | 900 s |

Las cuatro solicitudes negativas contenían únicamente **900 segundos**, nunca 300; por tanto no podían activar el piloto. Se persistieron sus UUID antes del envío. No hubo solicitudes de mutación exitosas, cambios de versión o filas de operación condicional en monitoring_audit: **0**. No se ejecutaron diagnósticos manuales ni peticiones ISAPI de prueba.

El acceso directo habitual de Windows continúa apuntando al ejecutable r5; SHA-256 `619776f532b009a4359c467cd35e4337cd430ceb19f084e2033785f3c8dcf3fc`. Se leyó para comprobarlo, sin modificar ejecutable, enlace, preferencias o DPAPI. La compatibilidad nueva se validó mediante el contrato API real, los hashes y los ensayos nativos previos; no se presenta como una nueva prueba gráfica Tauri en esta intervención.

## Observador y reversión individual

- Código protegido: `/opt/la-plata-it-monitor-pilot/observer-0103`.
- Plan/aprobación: `/etc/la-plata-it-monitor-pilot/observer-0103/`.
- Estado, baseline y notificaciones: `/var/lib/la-plata-it-monitor-pilot/observer-0103/`.
- Estado `prepared`; aprobación false; validUntil null; marcador ACTIVATED.json ausente; timer disabled/inactive; servicio inactive.
- Se solicitó un arranque de comprobación con el marcador ausente: systemd omitió ExecStart por ConditionResult=no, PID 0 y sin timestamp de ejecución. No se simuló una autorización ni se ejecutó el servicio de observación en producción.
- `runner.cjs --once` en preparado: **0 solicitudes**. `--check`: HTTPS, autorización administrativa y lector SQL read-only verificados, **0 escrituras**. Las consultas GET no generan diagnósticos ISAPI.
- Límites de la unidad: CPU 5%, RAM 128 MiB, swap 0, 48 tareas, timeout 50 s, I/O 5 MB/s lectura y 1 MB/s escritura sobre el dispositivo aprobado. Unidades renderizadas verificadas contra plantilla y permisos; no se amplió nftables.
- Las directivas BPF se conservan como defensa adicional; no se afirma que un build -BPF_FRAMEWORK las aplique. La lista de destinos/rutas/métodos del adaptador y el código protegido permanecen como controles verificables.
- Solo 5 y 11 pueden pasar de 900 a 300 tras una futura autorización. Keys/versiones se persisten antes del PATCH; la reversión 300→900 exige If-Match e Idempotency-Key propios. HTTP 412 detiene la reversión de ese DVR, deja el cambio ajeno intacto y notifica; no hay fallback al endpoint legacy sin precondición.
- Ventana futura fija de 86400 s; timer cada minuto, estado durable, manejo de reinicios, errores SQL y respuestas perdidas. Al cierre revierte únicamente los intervalos que siguen bajo su propia versión.
- Notificaciones durables locales (OPERATOR-REQUIRED.json/journal); sin envío externo. El token administrativo raíz se usa en memoria y es más amplio que dos DVR: la limitación de alcance está en el adaptador protegido, no en un token nuevo con scope estrecho. No se exportó al cliente.

## Baseline y estabilización

Baseline real de 24 horas actualizado por el lector SQL limitado:

| Sucursal | Comprobaciones | P95 duración | Timeouts |
|---|---:|---:|---:|
| 01 | 96 | 1133.75 ms | 1 |
| 03 | 95 | 555.50 ms | 0 |

La primera ventana desde la recuperación mostró un **P95 de retraso de 7739.61 ms**, por encima de los 5000 ms exigidos. Se conservó esa lectura y no se cambiaron umbrales. Tres comprobaciones posteriores sobre ventanas móviles de cinco minutos, solapadas, mostraron estabilización:

| Lectura Paraguay | P95 retraso | Máximo retraso | Pendientes | Conexiones | Duplicados / leases vencidos |
|---|---:|---:|---:|---:|---|
| 1/12/26, 8:54:35 a. m. | 3328.82 ms | 4287.72 ms | 2 | 3 | 0 / 0 |
| 1/12/26, 8:55:48 a. m. | 3335.75 ms | 4329.73 ms | 0 | 2 | 0 / 0 |
| 1/12/26, 8:58:43 a. m. | 3033.36 ms | 4329.73 ms | 0 | 2 | 0 / 0 |

Las tres cumplen los límites existentes: P95≤5 s, máximo≤30 s, cola≤10, conexiones≤8, duplicados/leases vencidos=0 y cadencia horaria≤450 s. La duración P95 de ejecución se conserva separada del retraso del scheduler en los JSON; no son la misma medición. CPU del backend observada: 0.907% de un núcleo, durante 613.373 s, no CPU total del servidor. Es evidencia puntual; no un ensayo de 24 horas ni una garantía para ampliar las 65 sucursales.

En el postcheck se observaron 223 trabajos clock (223 consultas reales) y 79 trabajos diagnostic (79 consultas reales) después de instalar. Las consultas reales no implican por sí solas respuestas satisfactorias del DVR. No hubo búsquedas de grabaciones nuevas dentro de esa ventana corta; no se forzaron, y sus configuraciones/code path se preservaron.

## Pruebas utilizadas

- Integridad/procedencia del artefacto exacto y baseline actual: repetidas en esta intervención.
- 50 pruebas nativas del r4 y ensayo protegido completo con guardián/reinicio/rollback: recibos del 30/11 reutilizados y vigentes al aplicar.
- 60 pruebas nativas operativas del observador/CAS: reutilizadas con fuentes funcionales idénticas verificadas; cubren carreras reales, ABA, respuesta perdida, PostgreSQL interrumpido/reiniciado, 900→300→900, conflicto independiente y contrato r5. Son grupos solapados, no 110 casos únicos nuevos.
- API real de producción: dos ETags, dos rechazos 412, dos rechazos 428, dos lecturas legacy y comprobación SQL de cero operaciones condicionales persistidas.
- Instalador y unidad de observador: instalación real, verificación systemd, ConditionResult=no sin ejecutar, estado preparado sin solicitudes, check de lectura/autorización y conservación de plan/permisos.
- Verificación final: integridad, release/schema/tooling, servicios, configuración completa preservada, 63 DVR/304 canales/65 sucursales/63 credenciales, monitoreo activo y estabilización de cola.

No se reejecutaron suites mutantes ni simulaciones de cambios sobre la base operativa. Las 24 horas simuladas de los ensayos previos no se presentan como un piloto productivo ya completado.

## Estado final y autorización pendiente

**Sí: la instalación e integración están listas para solicitar la activación controlada de 01/03**, manteniendo revalidación de estado al iniciar. Continúan **60 DVR a 15 minutos y 3 a 5 minutos** (07, 17 y 35, preexistentes); 01/03 permanecen a 15 minutos. INTERVALOS-DVR.csv muestra la configuración original preservada, comprobada por comparación completa posterior. Relojes a 5 minutos y grabaciones con sus intervalos originales; no se cambió concurrencia ni se activaron sondeos de 60 segundos.

Antes de activar falta la autorización explícita con referencia, responsable de conflictos y fecha/hora elegida; revalidar release, guardián, recursos, baseline y versiones. APPROVAL.json continúa false y no tiene plazo de activación. No se asignaron inicio/cierre. Los mantenimientos automáticos de Ubuntu ya documentados pueden introducir huecos: el observador debe registrarlos, sin certificar una ventana completa cuando falte evidencia.

Windows, DVR, historial e incidencias no se modificaron manualmente. El monitoreo normal siguió incorporando observaciones y recuperaciones. No hubo push.

[Operación, activación posterior y reversión](OPERACION.md). No ejecutar la activación como parte de este cierre.
