# Compatibilidad nativa de la reversión del piloto — auditoría de lectura

**02/12/2026. Resultado: compatibilidad del código y SQL validada en Ubuntu 24.04.4 LTS, Node.js 24.18.1 y PostgreSQL 16.15. No se encontraron incompatibilidades en el candidato ensayado. Falta el empaquetado protegido para instalarlo: no se desplegó ni se activó el piloto.**

Candidato: `pilot-observer-latency-evidence-20261202-dev1`, conservado sin modificaciones en `../pilot-latency-evidence-20261202/`.

## Procedimiento y restricciones

Se accedió por SSH y se ejecutó exclusivamente un arnés de auditoría en memoria. No se copiaron archivos al servidor, no se invocó el runner del observador, no se instalaron servicios y no se ejecutaron solicitudes a los DVR ni peticiones administrativas de escritura.

La validación completa aprobada transcurrió el **02/12/2026 de 10:13:05.037 a 10:13:06.409, Paraguay (UTC−03:00)**. Se utilizaron el rol `lp_monitor_pilot_backup` y la base `laplata_monitor_pilot`. PostgreSQL confirmó `transaction_read_only=on` y que el rol no es superusuario.

Todas las consultas se ejecutaron en transacciones `REPEATABLE READ READ ONLY`, con `statement_timeout=10s`, `lock_timeout=1s`, paralelismo de consulta desactivado y cierre mediante `ROLLBACK`. Los límites son locales a esas sesiones; no cambian parámetros del servidor.

Los tests Node se compilaron en memoria con una lista explícita de módulos admitidos. Las operaciones mutantes del sistema de archivos y los puntos de acceso de red del proceso de pruebas se bloquearon. Las restauraciones de los tests utilizan mapas y adaptadores ficticios: ninguna modifica intervalos reales.

Los accesos SSH/sudo pueden generar sus registros normales de auditoría. No se pretende que el servidor deje de escribir logs o datos de su monitoreo activo; se afirma que esta intervención no ejecutó modificaciones operativas.

## SQL sobre PostgreSQL 16 real

Se ejecutaron, en tres transacciones, la consulta original y la candidata sobre la **misma instantánea** de cada transacción. Los cortes reproducen las tres evaluaciones históricas que motivaron la reversión.

| Corte del 01/12, Paraguay | p95 sucursal 01 | p95 sucursal 03 | Muestras por DVR | Evidencias adicionales por DVR | Duración del par de consultas |
|---|---:|---:|---:|---:|---:|
| 19:47:02.092 | 387,90 ms | 1018,05 ms | 24 | 12 | 191,58 ms |
| 19:52:02.177 | 387,90 ms | 1018,05 ms | 24 | 12 | 188,76 ms |
| 19:57:02.115 | 387,90 ms | 1018,05 ms | 24 | 12 | 195,87 ms |

En las seis combinaciones dispositivo/ventana coincidieron exactamente el conteo, último ID, última finalización, timeouts y p95 entre la consulta original y la candidata. Las configuraciones retornadas también coincidieron. El cambio agrega la evidencia acotada; no cambia la población del percentil.

Los últimos checks de 03 fueron `1471496`, `1471740` y `1471962`, con latencias de **2290, 141 y 166 ms**. Los registros nuevos se entregaron en orden, con ID textual y `real_device_query=true`. No se utilizó una respuesta de caché como nueva lectura.

PostgreSQL reprodujo `1018.0499999999981 ms`: es la representación de punto flotante del p95 de **1018,05 ms**, sin un problema de compatibilidad o cálculo. La fórmula de interpolación y el umbral de **694,375 ms** permanecen sin cambios.

La duración de la tabla incluye arranque de `psql` y **las dos consultas completas**, no solamente la candidata. No es latencia ISAPI, ni retraso del scheduler, ni una comparación de rendimiento aislada entre las dos implementaciones. El muestreo es pequeño y no constituye una prueba de carga de 24 horas.

También se ejecutó `EXPLAIN (FORMAT JSON)` sin `ANALYZE`: PostgreSQL 16 aceptó el plan. Su costo estimado no se interpreta como milisegundos ni como consumo medido. No se añadieron índices, tablas o migraciones.

Las métricas de estado actual incluidas en las consultas históricas, como conexiones o leases, no se usan como si describieran recursos del 01/12. La reproducción de decisiones usa las muestras históricas guardadas del piloto.

## Pruebas nativas de condiciones de reversión

En el Node.js 24.18.1 de Ubuntu aprobaron **61 pruebas del candidato, 0 fallidas y 0 omitidas**, en aproximadamente **635 ms**, sin despliegue. Corresponden a las 61 pruebas nuevas del candidato que ya habían pasado localmente. Las 32 regresiones adicionales del código anterior, que completaron las 93 pruebas de Windows, no se presentan como repetidas en esta ejecución nativa.

Se verificaron:

- Marca persistida de último ID; reiniciar el objeto observador no contabiliza dos veces una lectura.
- Lectura rápida que interrumpe la confirmación consecutiva aunque el p95 móvil permanezca elevado.
- Tres lecturas nuevas lentas que sí exigen reversión.
- Tres grupos desfavorables sin lecturas compartidas, para detectar lentitud intermitente persistente.
- Evidencia ausente, truncada, malformada, omitida o con fechas regresivas/futuras, conservando falla segura.
- Timeouts, guardián, HTTPS, PostgreSQL, duplicados, leases, recursos, retrasos y antigüedad de comprobaciones.
- Conflictos administrativos, restauración simulada idempotente y errores SQL simulados sin declarar éxito inexistente.
- Una ventana virtual completa de 1441 muestras, con plazo de cierre fijo y restauración acotada.
- Runtime con solicitudes inyectadas: ninguna escritura, diagnóstico real o consulta ISAPI adicional.

La reproducción nativa de **628 muestras históricas**, sobre los 552 registros de tiempos guardados, confirmó:

| Escenario | Resultado |
|---|---|
| Política anterior y datos reales | Reproduce la reversión de las 19:57:02.115 |
| Candidato y mismos datos reales | No revierte por los picos arrastrados |
| Tres últimas lecturas lentas, simuladas | Revierte por `latency_11` |
| Latencia intermitente persistente, simulada | Revierte por `latency_11` |
| Guardián no satisfactorio, simulado | Revierte inmediatamente |
| Saturación de conexiones, simulada | Revierte tras las tres muestras existentes |

Las banderas de alcance y seguridad de esta reproducción son fixtures, no nuevas atestaciones. No se afirma que el candidato haya operado 24 horas reales ni que se haya ensayado una restauración efectiva sobre producción.

## Estado del monitoreo antes y después

- Backend `la-plata-it-monitor-pilot.service`: activo, mismo PID **2947065**, `NRestarts=0`, sin cambios antes/después.
- Timer del guardián: activo; estado leído `ok=true`, sin motivos ni advertencias.
- PostgreSQL: consultas satisfactorias. La unidad agregadora `postgresql.service` aparece `active/exited`, el estado habitual de esa unidad; no se confunde con el proceso que atiende la base.
- Timer del piloto: permaneció `inactive/dead`, como estaba tras la reversión anterior. No se inició ni se detuvo durante esta auditoría.
- IDs **5 y 11**: habilitados, `isapi`, **900 segundos** tanto antes como después.
- Las configuraciones devueltas incluyen **64 dispositivos, de los cuales 63 DVR están habilitados y activos**. Sus configuraciones coinciden en las consultas comparadas; los datos del monitoreo continúan evolucionando por sus propios ciclos.
- Sin cambios en SHA-256 de `STATE.json`, plan instalado, integridad del observador y `deployment.json` durante la prueba.
- Las fuentes enviadas y el manifiesto del candidato local se verifican mediante hashes. No se modificaron archivos del candidato para conseguir compatibilidad nativa.

La autenticación se cerró al finalizar y no se guardaron contraseñas ni tokens en los archivos del informe.

## Incidencias del arnés, sin efectos operativos

El primer envío no llegó al servidor: Windows rechazó un argumento excesivamente largo (`ENAMETOOLONG`). Se cambió el transporte local para enviar el contenido por entrada estándar, sin archivos remotos.

Un primer intento de la consulta auxiliar de identificación finalizó con una aserción del arnés. Esa consulta asumía la habilitación dentro de `device_monitoring`; el dato corresponde a `devices`. Se corrigió únicamente el arnés de lectura, incorporando el JOIN correspondiente. La consulta funcional del candidato no necesitó cambios. Los recibos fallidos se conservan para trazabilidad; no se ejecutaron operaciones de modificación en esos intentos.

## Dictamen de preparación

**La incompatibilidad pendiente de Ubuntu/PostgreSQL 16 queda despejada para el código, la consulta y las decisiones ensayadas.** El candidato puede pasar a preparar un despliegue controlado.

**Todavía no existe aquí un artefacto de instalación aprobado.** Antes de instalar hay que integrar conjuntamente `latency-evidence.cjs`, `decision.cjs`, `observer.cjs` y `ops.cjs` en un paquete protegido nuevo, verificar su SHA-256/manifiesto/atestaciones y conservar el observador anterior para reversión. Copiar solo la decisión al colector antiguo produciría evidencia incompleta y no es un procedimiento válido.

Esta auditoría de lectura no ensaya la instalación bajo systemd ni ejecuta la reversión real con el guardián activo: son operaciones fuera del alcance autorizado. Deben conservarse las pruebas del mecanismo existente y completar la verificación del artefacto antes de intervenir. La autorización de despliegue y una eventual nueva activación del piloto son decisiones posteriores; los quince minutos actuales no se cambian.

Evidencias: `EVIDENCIA.json`, `NATIVE.log`, `RESULTADO.json`, recibos SSH y `SHA256SUMS.txt`. Verificación local reproducible:

```powershell
node deployment/linux/pilot-latency-native-readonly-20261202/verify.cjs
```
