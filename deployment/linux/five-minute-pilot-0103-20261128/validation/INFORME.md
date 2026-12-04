# Validación del piloto 01 y 03 — 28/11/2026

> Seguimiento: la [corrección posterior de concurrencia](../../pilot-0103-concurrency-20261128/INFORME.md) resuelve If-Match en desarrollo y laboratorio. Este documento conserva la investigación del código anterior, que sigue en producción hasta un despliegue autorizado.

**El piloto no se activó.** Se verificaron autorización, respaldo y línea base en producción exclusivamente en lectura. Se implementaron el núcleo del observador, estado durable y reversión condicional experimental, y se ensayaron en un laboratorio Ubuntu/PostgreSQL independiente.

**Resultado:** las pruebas pasan, pero **la activación con reversión automática segura sigue bloqueada**: el PATCH administrativo actual no valida una precondición atómica de revisión. Se confirmó en aislamiento que un `If-Match` obsoleto no impide la escritura. No se modificó producción para corregirlo ni se conectó el adaptador experimental a su base.

## Verificación directa de producción

Auditoría SSH con host estricto, contraseña introducida en el prompt y sin almacenarla. SQL READ ONLY con límites y ROLLBACK. Por HTTPS se hicieron únicamente GET de autorización y estado de los dos dispositivos; cero PATCH/POST y cero consultas a DVR.

- Release conservado: **`20261126T210558Z-ba71ac20`, 6.5.42-monitoring-phase1.1, revisión 36, esquema 020**.
- `/api/inventory/access`: **authenticated=true, write_enabled=true**, certificado validado. Es evidencia de autorización al instante de la consulta, no garantía de vigencia durante una futura ventana de 24 h.
- DVR **5 → sucursal 01** y **11 → sucursal 03**: activos, habilitados, sucursales habilitadas, método ISAPI e **intervalo 900 s** en los GET y la captura SQL posterior.
- Mapa final leído: **60 DVR a 900 s y tres a 300 s**. No cambió ningún intervalo.
- No se exportaron tokens, claves, credenciales DVR ni archivos DPAPI.

### Respaldo actualizado

| Campo | Resultado |
|---|---|
| Archivo existente | `20261128T054012364Z-a976516b.dump.cms` |
| Directorio | `/var/backups/la-plata-it-monitor-pilot/` |
| Tamaño | **77.506.072 bytes** |
| SHA-256 recalculado | **`35cf37d890c3fdb3741b0d87478e1eb7e9cde821cd93879a26f2597c5f8dc41d`** |
| Antigüedad al auditar | **7,34 h** |
| Comprobación de formato | OpenSSL pudo leer el contenedor CMS |
| Permisos observados | Propietario root, sin acceso para otros usuarios |
| Último resultado del servicio | success, código 0; salida 28/11 03:03:46 Paraguay |

No se generó otro respaldo ni se descifró/restauró este archivo. Su hash y formato no sustituyen una restauración. La recuperación histórica probada sigue siendo la documentada en `restore-cursor-20261126/PRODUCTION.json` para el respaldo del 26/11; no se atribuye esa prueba al archivo nuevo. Antes de activar deberán revalidarse frescura del respaldo y disponibilidad/custodia de claves, sin moverlas al repositorio.

## Línea base actualizada y congelada

Ventana fija: **27/11/2026 10:24:09,590 → 28/11/2026 10:24:09,590 Paraguay** (13:24:09,590 UTC). `BASELINE.json` conserva **768 checks terminados** de 5/11: 192 generales y 576 horarios, con IDs, tiempos, latencia, categoría y métricas de caché permitidas. Sin XML ni datos de acceso.

Los conteos y p95 recalculados desde esas filas coinciden con los agregados de `EVIDENCIA.json`. No se compara contra una ventana móvil de producción ni se muestrea el historial de estos dos equipos. Los números siguientes son de la misma ventana, no percentiles mezclados de días distintos.

| Métrica | 01 / DVR 5 | 03 / DVR 11 |
|---|---:|---:|
| Generales terminados | **96** | **96** |
| Latencia media del check | 236,78 ms | 249,54 ms |
| Latencia p95 del check | **467,75 ms** | **454,75 ms** |
| Timeouts / errores generales | **0 / 0** | **0 / 0** |
| Retraso p95 programado→inicio | 1.000,52 ms | 1.056,95 ms |
| Retraso máximo programado→inicio | 1.018,44 ms | 1.132,01 ms |
| Duración media del trabajo | 323,23 ms | 330,49 ms |
| Trabajos horarios | 288 | 288 |

La duración del trabajo incluye procesamiento/persistencia; no equivale a latencia HTTP. La cola fue cero en la fotografía final, con cero leases vencidos y concurrencia máxima registrada de dos. Las trazas cubren los retrasos de los trabajos reclamados del día; la fotografía no prueba una cola vacía continuamente.

PostgreSQL: **tres conexiones** a la base en la consulta, cero idle in transaction, `max_connections=100` intacto. El pool es compartido: no hay una conexión atribuible exclusivamente a cada DVR. **No existe una serie completa de conexiones de estas 24 h**; el observador futuro deberá registrarla cada minuto. No se inventó un máximo diario a partir de ese valor puntual.

`PLAN-VALIDATED.json` conserva la referencia nueva, sin autorizar activación. Los límites relativos de latencia derivados son **584,6875 ms para 01 y 568,4375 ms para 03** (1,25×p95), además del techo absoluto de 2.000 ms. No se sobrescribió la referencia inicial de `PLAN.json` para fingir que siempre fue la misma.

## Implementación de desarrollo

| Archivo | Implementado |
|---|---|
| `../observer.cjs` | Una observación por paso, plazo inmutable de 24 h, no solapamiento en una instancia, persistencia de intención de restauración, recuperación parcial/idempotente, conflictos y cierre seguro. No contiene cliente productivo ni activa tareas. |
| `../atomic-store.cjs` | JSON con reemplazo atómico y fsync; límites de estado/log; recuperación del temporal incompleto; verificación de rutas protegidas en Linux. El despliegue requiere además exclusión del proceso/oneshot propio. |
| `../decision.cjs` | Política por DVR con referencia inyectable, muestra mínima, tres lecturas nuevas para degradación, desconocidos explícitos, cadencia horaria independiente y criterios críticos. |
| `../OBSERVACION.sql` | Snapshot de solo lectura por DVR/tipo, ventana limitada y configuración sin secretos; ejecutado con rol de lectura real en PostgreSQL 16 aislado. |
| `native.test.cjs` | Clúster nuevo, esquema 001–020, datos ficticios, rol lector, reversión condicional experimental y API actual por HTTPS con certificado propio de laboratorio. |

El núcleo registra conexiones, latencias, timeouts, cola, recursos y salud mediante una lista permitida. No guarda el objeto de respuesta original ni campos arbitrarios. No vuelve a contar la misma consulta como medición nueva. Las confirmaciones del monitor y las reglas de incidencias no se modificaron.

Los adaptadores se suministran explícitamente; no se leen credenciales de producción desde el observador. El adaptador para la API productiva actual está **deshabilitado y falla de forma cerrada** (`atomic_rollback_adapter_unavailable`). No existe un demonio/timer instalado ni una integración productiva de colector→ejecutor lista para habilitar.

### Ensayo del observador

- **1.441 muestras virtuales de un minuto** recorren T0→T0+24 h; vuelve exclusivamente 5/11 a 900 y deja el control externo intacto.
- Reiniciar el observador reconstruye su estado sin extender el plazo. Un hueco de observación queda visible y no permite declarar completas las 24 horas.
- Tres fallos PostgreSQL solicitan restauración; si el acceso necesario sigue caído, queda pendiente y después requiere operador, sin inventar un éxito.
- Si cae el proceso después del cambio pero antes de guardar su recibo, la restauración experimental reconoce el resultado propio y no duplica la escritura.
- Cambios concurrentes de intervalo/revisión detienen la restauración de ese equipo; no se revierte ni reactiva a otro administrador.
- La autorización perdida, cambio de release/alcance, datos insuficientes, vencimiento, límites de evidencia y una lectura demasiado antigua se tratan explícitamente.

**Las 24 h fueron simuladas con reloj virtual; no transcurrió una observación real de 24 h en producción o laboratorio.**

## Pruebas nativas y limitación comprobada

Laboratorio recuperado localmente, con disco hijo independiente del laboratorio previo, red QEMU restringida y SSH únicamente por loopback. Entorno observado: **Ubuntu 24.04.5 LTS, Node 24.18.1 y PostgreSQL 16.15**. Clúster desechable exclusivo en `/var/lib/pilot-0103-lab/pg`, puerto **56439**, base `pilot_0103_lab`. Ninguna conexión de estas pruebas a la base del monitor ni a `10.0.111.140`.

| Ejecución | Aprobadas | Fallidas | Omitidas |
|---|---:|---:|---:|
| Pruebas locales de decisión/observador | **32** | 0 | 0 |
| Repetición e integración nativa | **39** | **0** | **0** |

Las 39 incluyen las 32 repetidas y las pruebas nativas; no son 71 pruebas diferentes. No se ejecutaron suites completas de backend/Windows, porque no se modificaron sus fuentes ni se preparó un despliegue de esos componentes.

Se probaron rol SQL sin escrituras, snapshot real, dos restauradores concurrentes, cambios de otro administrador, reinicio real del PostgreSQL desechable, recarga de estado desde otro proceso y TLS sin excepciones inseguras. Grabaciones del fixture y dispositivo no participante se compararon antes/después y permanecieron iguales. Cero llamadas al diagnóstico simulado: navegar/verificar/restaurar configuración no generó ISAPI.

El primer ensayo tuvo errores del montaje de fixtures: faltaba poblar las sucursales, por lo que el JOIN no insertó dispositivos. También se corrigió el arranque de reintento para especificar su puerto 56439. Se conservaron las trazas iniciales; no se modificaron verificadores ni esquema del proyecto para aprobar. Después de corregir el entorno, la repetición final aprobó las 39 pruebas.

### Por qué no puede aprobarse aún la reversión automática productiva

En el ensayo HTTPS se usaron **los módulos reales** `monitoring/service.js`, router y autorización, con base ficticia y sin iniciar el scheduler. El GET devuelve ETag. Después, un PATCH con `If-Match: "deliberately-stale-revision"` obtiene **HTTP 200 y cambia el intervalo** del fixture.

Esto no se probó escribiendo en producción. El código actual valida la autorización y el cuerpo, pero no compara ese encabezado con una revisión dentro de la transacción. El ETag automático de Express no convierte ese PATCH en compare-and-swap.

La reversión experimental del laboratorio sí compara revisión/propietario dentro de una transacción y con locks. **Su tabla de propiedad y trigger son fixtures del clúster aislado, no una migración ni solución instalada en el monitor.** No se puede trasladar esa escritura SQL directa a producción para eludir la API/autorización.

Para resolverlo se necesita un mecanismo compatible de precondición **atómica** en el servidor, bajo la autorización existente: revisión de configuración estable (no `next_due_at`), identidad/destino y cambios administrativos relevantes, comparación dentro del lock de actualización, rechazo sin cambios ante conflicto, e idempotencia por operación. Puede diseñarse con las estructuras actuales, pero no se declara que su implementación no necesite revisar otros componentes. Requiere corrección/ensayo y autorización de despliegue aparte.

Una ventana coordinada con un único operador permite reversión manual revisada, pero no demuestra exclusión técnica frente a otro administrador. No se presenta como equivalente ni se garantiza automáticamente con GET→PATCH.

## Estado final y limpieza

- Producción: ambos DVR siguen a **900 s**, resto de intervalos, grabaciones, relojes e incidencias intactos. Autorización y datos originales conservados.
- No se instaló observador, ejecutor, servicio, timer, migración, paquete o cliente Windows; no hubo push.
- El clúster temporal quedó **detenido**, verificado con pg_ctl. Se apagó únicamente la VM local hija y QEMU terminó con código 0. El disco hijo se conserva para reproducir evidencia; no se borró el laboratorio anterior.
- No se copiaron al proyecto las claves TLS temporales; permanecen en el disco del laboratorio apagado. El certificado se utilizó como CA explícita solo en Node, sin instalar confianza en Windows.
- `NATIVE-ENV.log` permite comparar los hashes de siete archivos exactos ejecutados con los locales. `RESULTADO.json` marca **readyToActivate=false** y el motivo.

El [procedimiento de activación condicionado](ACTIVACION.md) define qué falta. El piloto está mejor validado, **no autorizado técnicamente para restauración automática con la API actual**.
