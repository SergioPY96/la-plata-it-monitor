# Candidato local: confirmación de latencia con evidencia nueva

02/12/2026 · `pilot-observer-latency-evidence-20261202-dev1`.

**Implementado y validado exclusivamente en desarrollo. La reproducción de las 628 muestras reales ya no solicita la reversión causada por los dos picos arrastrados. Las simulaciones de lentitud sostenida, lentitud intermitente persistente, fallas críticas y saturación siguen solicitando reversión. No se conectó a Ubuntu ni a DVR, no se modificó producción y no se activó ningún piloto.**

## Organización del candidato

Se conservaron intactos los fuentes anteriores y el artefacto protegido r3. El candidato se encuentra en esta carpeta, con copias adaptadas de `decision.cjs`, `observer.cjs` y `ops.cjs`, y el módulo nuevo `latency-evidence.cjs`. Usa el mismo flujo de observación y reversión; no incorpora otro despachador ni modifica el backend de monitoreo.

`PLAN.json` y `atomic-store.cjs` son copias sin modificaciones del mecanismo previo. El plan por defecto es una referencia de pruebas preparada y no activada. En la reproducción se inyecta el plan realmente instalado durante el piloto, conservado en la auditoría anterior. No se usan los números del borrador para reconstruir sus decisiones.

No se alteraron los constructores de paquetes históricos, manifiestos, archivos protegidos ni atestaciones para hacer pasar las pruebas. El validador comprueba SHA-256 del artefacto r3 completo y de los fuentes originales, además del hash registrado de `TIMINGS.json`.

## Criterio implementado

Se mantienen los mismos límites relativos y absolutos del p95, el mínimo de 20 muestras y las tres confirmaciones. Para sucursal 03, en la reproducción, el límite sigue siendo **694,375 ms**. No se elevó para evitar la reversión.

El p95 móvil sigue calculándose sobre la ventana de dos horas y permanece visible. Una ventana elevada, por sí sola, deja de incrementar las confirmaciones de latencia. Ahora se admiten dos caminos de evidencia nueva:

1. **Lentitud consecutiva:** tres comprobaciones nuevas, realmente ejecutadas, con latencia individual superior al límite y p95 móvil elevado. Una lectura rápida o no verificable interrumpe esta secuencia.
2. **Lentitud intermitente persistente:** tres grupos consecutivos que no se solapan, cada uno con tres lecturas nuevas verificables y p95 del grupo superior al mismo límite, manteniéndose elevado el p95 móvil. Cada ID pertenece a un solo grupo. Un grupo normal interrumpe esta segunda secuencia.

El segundo camino evita ocultar una degradación repetida de la cola de latencias que incluya respuestas rápidas intercaladas. No transforma las tres muestras de un grupo en una estimación estadística robusta de toda la población: es un requisito operativo de evidencia renovada, complementado por la ventana móvil existente. Los grupos no comparten lecturas, aunque la red y el equipo puedan mantener correlaciones físicas entre ellas.

La confirmación consecutiva requiere tres lecturas distintas; con una agenda de cinco minutos, abarca aproximadamente diez minutos desde la primera lectura lenta a la tercera, más la demora del observador. El camino por grupos requiere nueve lecturas nuevas: aproximadamente cuarenta minutos entre la primera y la novena, si el p95 permanece elevado. Los controles críticos y de recursos no esperan esos plazos.

Estos son los comportamientos del candidato, no intervalos aplicados: ambos equipos conservan sus quince minutos de producción.

## Integridad y continuidad de la evidencia

- El colector conserva un máximo de **12 registros técnicos por DVR**: ID decimal como texto, latencia, finalización y `real_device_query`. Los IDs se conservan sin pérdida de precisión incluso por encima del entero seguro de JavaScript.
- Solo utiliza checks generales ya finalizados dentro de la ventana actual. No consulta al DVR, no usa resultados de identidad o compatibilidad como nuevas mediciones y no genera nuevos checks.
- La marca de último ID se persiste junto con las secuencias. Consultar otra vez el mismo check no incrementa ninguna confirmación ni completa un grupo nuevo.
- Al iniciar una versión nueva o perder continuidad de observación, se establece una marca inicial sin reutilizar confirmaciones antiguas.
- Un hueco de observación conserva el control de incompletitud anterior. Una separación excesiva entre lecturas interrumpe las secuencias de latencia.
- Datos faltantes, IDs duplicados o fuera de orden, fechas futuras o regresivas, cobertura truncada de registros no vistos y consultas omitidas no se convierten en lecturas satisfactorias.
- Si llegan varias lecturas nuevas juntas, se procesan una vez y en orden. Una secuencia de tres lecturas lentas no queda oculta porque el último registro del lote sea rápido.
- Se conservan los límites previos del log: 8192 bytes por muestra y 16 MiB totales. Las pruebas comprueban el tamaño y la exclusión de campos arbitrarios. No se guardan cuerpos ISAPI, credenciales ni cabeceras.

## Protecciones conservadas

Permanecen sin cambios las decisiones inmediatas por guardián, HTTPS o PostgreSQL no satisfactorios, resultados duplicados, leases vencidos no recuperados, retraso crítico del scheduler, cadencia horaria degradada y antigüedad de la última comprobación general.

También se mantienen los límites de conexiones, CPU, memoria, pendientes y retrasos, su confirmación por muestras, la política de timeouts y la parada por observación repetidamente incompleta. Esta mejora cambia exclusivamente la confirmación de degradación por latencia; no revisa la política de confirmación de timeouts.

La pérdida de autorización, alcance o release continúa bloqueando acciones automáticas. La reversión conserva su alcance de IDs 5 y 11, la precondición protegida existente, la conservación de cambios de otro administrador, los avisos de conflicto y la recuperación idempotente tras interrupciones. No se cambió `pilot-api.cjs` ni la API administrativa.

## Reproducción del piloto real

Fuente: 552 filas históricas de tiempos y metadatos, más 628 muestras del observador. Se utilizaron únicamente archivos locales obtenidos durante la auditoría previa. Las banderas de alcance y seguridad de la reproducción son fixtures; no son nuevas atestaciones del servidor.

| Evaluación, Paraguay 01/12 | Check nuevo | Latencia nueva | p95 móvil | Confirmaciones anteriores | Nuevas, consecutivas / grupos |
|---|---|---:|---:|---:|---|
| 19:47:02.092 | 1471496 | 2290 ms | 1018,05 ms | 1 | 1 / 0 |
| 19:52:02.177 | 1471740 | 141 ms | 1018,05 ms | 2 | 0 / 0 |
| 19:57:02.115 | 1471962 | 166 ms | 1018,05 ms | 3: revertir | 0 / 1: observar |

El código original reproduce la reversión real de las **19:57:02.115**. El candidato procesa las mismas 628 muestras sin solicitar reversión. El p95 continúa alto; no se borran los picos ni se reclasifican sus lecturas como rápidas. La sucursal 01 no presenta una causa de reversión con ninguno de los dos criterios.

La evidencia termina con el cierre real del piloto. **No se afirma que el candidato haya completado 24 horas reales a cinco minutos.** Los datos posteriores a quince minutos no se utilizan para simular que el piloto hubiera continuado.

## Regresiones y escenarios adversos

Resultado final: **93 pruebas aprobadas, 0 fallidas y 0 omitidas** con Node.js 22.17.1 en Windows. Incluyen 61 pruebas del candidato y 32 pruebas anteriores ejecutadas sin modificar.

| Caso | Resultado |
|---|---|
| 628 muestras históricas con la política original | Reversión a la hora real |
| Mismas muestras con el candidato | Sin reversión por los picos arrastrados |
| Tres lecturas nuevas de 1600 ms en la secuencia final, simuladas | Reversión por `latency_11` a las 19:57:02.115 |
| Lentitud intermitente en nueve lecturas finales, con tres grupos nuevos desfavorables | Reversión por `latency_11`, aunque la última lectura sea rápida |
| Guardián no satisfactorio simulado a las 19:47 | Reversión inmediata a las 19:47:02.092 |
| Nueve conexiones PostgreSQL simuladas desde las 19:47 | Reversión a las 19:49:02.073, tras tres muestras |
| Rate de timeouts desfavorable con lecturas rápidas | Reversión por el control de timeouts existente |
| Reinicio del objeto observador con estado JSON persistido | Sin contar dos veces el mismo ID |
| Conflicto administrativo durante restauración simulada | No sobrescribe ese DVR; restaura el otro y exige operador |
| SQL inaccesible en recopilación o restauración | Falla segura, sin declarar restauración inexistente |
| 1441 muestras virtuales de una ventana completa | Restauración final acotada, sin extender el plazo de 24 h |
| Navegación del runtime simulado | Misma cantidad de GET y una recopilación SQL por ciclo, sin escrituras ni diagnósticos |

Durante la elaboración se corrigieron expectativas de pruebas: el motivo final de observación incompleta es la guarda acumulada, y un escenario largo debía mantener fresco también el otro DVR para aislar la latencia. Se mantuvo la comprobación de antigüedad del otro equipo. El ensayo SQL usó tolerancia numérica de `1e-8` para la representación de `percentile_cont`; no se cambió el cálculo SQL.

## Validación SQL local y límites pendientes

La consulta del candidato se ejecutó satisfactoriamente en un **clúster PostgreSQL 18.3 temporal e independiente de Windows**, con 24 checks sintéticos. Se comprobaron la transacción de lectura, p95, límite de 12 registros, orden y precisión de IDs grandes, marca de consulta real y un DVR sin checks.

Este ensayo **no sustituye Ubuntu/PostgreSQL 16**. No se ejecutó la suite nativa protegida del perfil Linux ni se afirma compatibilidad nativa completamente aprobada. Antes de desplegar hay que validar allí el plan y costo SQL, el runtime completo, los límites del servicio, el guardián y la reversión protegida.

El proceso temporal se detuvo en todos los ensayos. Se conservaron dos directorios sintéticos locales, sin credenciales, ambos sin `postmaster.pid`:

- `C:\Users\5200788\AppData\Local\Temp\laplata-latency-sql-mAcAhm`.
- `C:\Users\5200788\AppData\Local\Temp\laplata-latency-sql-AAshe8`.

No se forzó su eliminación ni se modificó el servicio PostgreSQL instalado. El recibo `SQL-LOCAL.json` corresponde al ensayo final aprobado.

## Revisión y próximos pasos

El candidato evita la reversión observada y mantiene detección de problemas reales en los escenarios ensayados. No es una garantía universal contra decisiones incorrectas; el nuevo criterio deberá calibrarse con más ventanas reales y validarse nativamente antes de su uso.

No necesita migraciones ni cambios del cliente Windows. Para un despliegue posterior se necesitará un artefacto nuevo que incluya el módulo adicional, el colector y el observador compatibles, con manifiesto, integridad, respaldo y reversión probados. **No debe copiarse solo `decision.cjs` al observador anterior:** si falta la evidencia nueva, el candidato falla de forma segura por observación incompleta.

La activación futura y sus intervalos requieren autorización separada. No se generó un paquete aprobado para instalar ni se ejecutó el actualizador. La versión y los intervalos de producción quedan intactos; tampoco se renovaron autorizaciones ni se modificaron incidencias o históricos.

Para repetir las regresiones locales:

```powershell
node deployment/linux/pilot-latency-evidence-20261202/validate.cjs
```

Evidencias: `TESTS.log`, `VALIDATION.json`, `REPLAY.json`, `SQL-LOCAL.json` y `SHA256SUMS.txt`. El script opcional `sql-local.cjs` crea exclusivamente su propio clúster temporal de PostgreSQL 18 en Windows; no es un script de instalación del servidor.
