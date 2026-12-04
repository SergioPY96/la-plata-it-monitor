# Caché ISAPI corregida y piloto 01–05

**16/11/2026, horario de Paraguay.** Etapa 1 desplegada y validada. Etapa 2 configurada y en observación; **todavía no hay una ventana operativa completa que autorice ampliar el piloto**.

## Etapa 1: corrección de caché

La causa era una comparación de cadenas `JSON.stringify`: PostgreSQL JSONB reordena claves y una identidad idéntica parecía un equipo diferente al renovar cada hora. Se sustituyó esa comparación por `isDeepStrictEqual`, del módulo incorporado `node:util`. No hay dependencias nuevas.

El cambio funcional se limita a `backend/src/adapters/recorders/hikvision/index.js`. Se mantienen la caducidad de identidad de una hora, la de compatibilidad de seis horas y las invalidaciones por cambios reales de identidad, firmware, credenciales/destino, canales, errores y autenticación. Los aciertos no prolongan las fechas originales de compatibilidad. Señal, HDD y reloj siguen utilizando consultas frescas; una omisión de consulta de eventos incompatible continúa como No verificable.

Pruebas:

| Validación | Resultado |
| --- | --- |
| Backend completo | **420 aprobadas**, cero fallidas; 37 integraciones condicionales omitidas en esta ejecución general. |
| Escritorio completo | **188 aprobadas**, cero fallidas; cuatro condicionales omitidas. |
| Ubuntu / Node.js 24 / PostgreSQL 16 aislado | **63 aprobadas**, cero fallidas y cero omitidas; red privada, base temporal independiente y clúster eliminado al finalizar. |
| Persistencia simulada JSONB | 72 ciclos consecutivos a cinco minutos; no invalida compatibilidad al renovar identidad y sí consulta de nuevo al cumplir seis horas. |
| Simulación adicional de 24 h | Con orden JSONB: **648 → 608 operaciones** por DVR a cinco minutos; son datos simulados, no un ahorro real diario medido después de publicar. |
| Simulación existente de 65 DVR | Conserva resultados frescos y detección de desconexión, señal/HDD y recuperación con concurrencia máxima de dos. |
| Promoción | Casos negativos de alcance, duplicados, alteración, caducidad y evidencia incompleta rechazados. |

La primera ejecución completa encontró dos pruebas históricas de promoción que usaban la fecha real y recibos ya vencidos. Se fijó únicamente el reloj de esas pruebas a la fecha del recibo; no se cambiaron recibos ni caducidades del actualizador. La repetición completa pasó. Archivos: `backend/test/isapi-cache.test.js`, `backend/test/isapi-cache-promotion.test.js` y `backend/test/dvr-inventory-promotion.test.js`.

Despliegue real, mediante el mecanismo 6.5.42 compatible con las herramientas 6.5.18, con alcance de un archivo, manifiesto y recibo nativo exactos, respaldo cifrado y reversión preparada:

- Versión: **`6.5.42-isapi-cache-jsonb`**, revisión **27**.
- Release: `20261116T140519Z-12911cdb`; anterior conservado: `20261114T134106Z-75815080`.
- Publicación verificada a las **11:05:40**; HTTPS, PostgreSQL, programador, guardián y protecciones satisfactorios.
- SHA-256 del adaptador instalado: `09f5fd44eeb567357d291cab5ef8d8272d9c6a954eb955495bb12d9620f66122`.
- Esquema 019 conservado: **cero migraciones**. Sin cambios de intervalos durante la publicación, sin modificaciones de DVR ni credenciales.
- Artefacto acotado de promoción comprimido, transportado como `promotion.b64`: SHA-256 de sus bytes comprimidos `0b6a49a25dc715c59fe13cbc5b59e54b8d779499ab2a7bcd43913cc14ea7def5`.

Respaldo previo conservado en Ubuntu:

```text
/var/backups/la-plata-it-monitor-pilot/20261116T140504210Z-8d9a247f.dump.cms
SHA-256 ba8b368a45c47bef389ec7a36ade20eb66352674970b3259223b161437bff67d
```

Se verificó integridad, no se sobrescribió ni restauró la base operativa. La prueba nativa utilizó su propio PostgreSQL. No se afirma haber repetido una restauración del respaldo operativo en esta etapa. Las aprobaciones y artefactos anteriores permanecen intactos. Evidencia: `SERVER.json`, `NATIVE.json`, `PACKAGE.json` y logs.

## Etapa 2: piloto de cinco minutos

La autorización administrativa se comprobó mediante HTTPS con el mecanismo existente del servidor. Su token solo se leyó dentro del proceso; no se imprimió ni copió al proyecto. Se validaron sucursal, ID, ciclo de vida activo, habilitaciones y método antes de escribir. La configuración se aplicó mediante la API administrativa, que conserva la auditoría existente.

| Sucursal | ID DVR | General anterior | General nuevo | Próximo vencimiento conservado al configurar |
| --- | ---: | ---: | ---: | --- |
| 01 | 5 | 900 s | **300 s** | 16/11 11:09:26 |
| 02 | 10 | 900 s | **300 s** | 16/11 11:21:52 |
| 03 | 11 | 900 s | **300 s** | 16/11 11:21:58 |
| 04 | 12 | 900 s | **300 s** | 16/11 11:13:51 |
| 05 | 13 | 900 s | **300 s** | 16/11 11:14:19 |

Aplicación completada a las **11:08:03**. No se adelantaron vencimientos para fabricar ciclos de prueba ni provocar una ráfaga. Por eso los primeros resultados de 02/03 todavía estaban pendientes en la fotografía inicial. Los siguientes ciclos usan el intervalo nuevo.

El mapa anterior completo quedó protegido en Ubuntu en `cache-jsonb-validation/PILOT-BEFORE.json`; sus cinco valores relevantes están en `SERVER.json`. Se comparó toda la configuración antes/después, admitiendo exclusivamente esos cinco cambios de intervalo.

- **63 DVR registrados**, ahora **8 a cinco minutos y 55 a quince**. Los otros tres a cinco minutos siguen siendo 07, 17 y 35.
- Relojes a **300 s**, grabaciones de 08/65 a **3.600 s**, computadora TCP y demás configuraciones sin cambios.
- Sin altas automáticas, cambios de ramas o ampliación a otros dispositivos.
- Tauri real, mediante el cliente Windows existente: HTTPS, autorización restaurada sin login, 65 sucursales/63 DVR, intervalos 8/55 y alertas legibles. Cero diagnósticos o escrituras iniciados por la prueba de interfaz. No fue necesario recompilar el cliente.

### Observación inicial, no dictamen de 24 horas

Fotografía del **16/11 a las 11:14:20**:

- Tres diagnósticos generales: uno en 01, uno en 04 y uno en 05.
- Media **196,67 ms**, p95 **256,7 ms**; cero errores y cero timeouts.
- Cero trabajos pendientes, cero leases vencidos; mayor separación horaria observada en la ventana de control: **301,269 s**.
- Backend activo; supervisor activo; ninguna condición de reversión.
- Aún no había búsquedas automáticas de grabaciones ni transiciones de incidencias posteriores al inicio en esa muestra corta. No se presenta su ausencia como prueba de recuperación o de ausencia de fallas.

Esto acredita la configuración y los primeros ciclos; **no demuestra todavía el comportamiento completo de los cinco equipos ni la renovación real de seis horas después de este despliegue**. Estas comprobaciones siguen durante la observación y deberán contrastarse con los checks guardados.

### Supervisor temporal y reversión condicionada

Se inició la unidad transitoria exclusiva **`la-plata-monitor-jsonb-pilot-observer.service`**, separada del backend y del guardián. Consulta PostgreSQL en modo lectura cada minuto y escribe únicamente evidencia protegida del piloto. Lee tiempos, p95, timeouts, cola, leases, separación horaria, CPU/memoria, grabaciones e incidencias. La única operación de modificación que puede ejecutar es la reversión administrativa de los cinco intervalos originales.

Ventana prevista: **16/11/2026 11:08:03 → 17/11/2026 11:08:03, Paraguay**. No programa ampliaciones. Al finalizar registra `window_finished_requires_review`: el cierre de la ventana no equivale a aprobación automática y no cambia nuevamente los intervalos.

Recursos propios: CPU máxima 5% de un núcleo, memoria 96 MiB, 24 tareas, filesystem de sistema de solo lectura excepto la carpeta de evidencia, `NoNewPrivileges`, `ProtectHome`, `PrivateTmp` y duración limitada. Usa cuenta root para las lecturas administrativas y la reversión mediante la API existente; no recibe secretos como argumentos. Scripts y registros están en carpeta root protegida; archivos a 0600. Usa un lock de kernel para evitar supervisores duplicados.

Criterios efectivos de parada/reversión:

- Inmediata: lease vencido, más de dos leases activos o separación horaria mayor a 450 s.
- Tras tres lecturas consecutivas: más de diez pendientes, retraso superior a 60 s, CPU del backend superior a 0,15 de un núcleo o memoria superior a 384 MiB.
- Con al menos veinte diagnósticos: tasa de timeouts superior al 2% o p95 superior a 2 s durante tres lecturas consecutivas. Es una protección conservadora del piloto, no prueba de causalidad de una falla de red.
- Tres errores consecutivos que impidan observar: intenta revertir. Si la API, PostgreSQL o la seguridad no permiten hacerlo, registra `blocked_rollback_requires_operator`, sin saltar autorizaciones ni reiniciar el backend para forzarlo.
- Ante una configuración o despliegue externo, se detiene para revisión, sin sobrescribir la decisión de otro administrador ni reactivar equipos deshabilitados.

La reversión comprueba que cada equipo siga activo/habilitado y a 300 s; respeta conflictos y no cambia otros intervalos. Se probaron tres escenarios administrativos con HTTPS/archivos en memoria: reversión exacta, conflicto por equipo deshabilitado y autorización rechazada. No se revirtieron equipos reales para generar evidencia. El supervisor pasó diez escenarios de decisión y una lectura nativa real en modo seco, sin escrituras SQL.

**Límites:** la unidad es transitoria y no está habilitada al arranque; un reinicio de Ubuntu interrumpe esta observación. En ese caso debe retomarse y revisarse la cobertura antes de aprobar otro lote. La vigilancia de seguridad permanente del backend sigue a cargo del guardián existente. No se garantiza una reversión si PostgreSQL/API están caídos o la autorización fue revocada: se registra el bloqueo para intervención. No se modifican los DVR para resolver ninguna condición.

## Consulta y recuperación

Dentro de Ubuntu, con autorización administrativa:

```bash
sudo systemctl status la-plata-monitor-jsonb-pilot-observer.service --no-pager
sudo cat /var/lib/la-plata-it-monitor-pilot/cache-jsonb-validation/WATCH-STATUS.json
sudo tail -n 5 /var/lib/la-plata-it-monitor-pilot/cache-jsonb-validation/WATCH.jsonl
```

Reversión manual **solo del piloto**, si corresponde:

```bash
sudo systemctl stop la-plata-monitor-jsonb-pilot-observer.service
sudo node /var/lib/la-plata-it-monitor-pilot/cache-jsonb-validation/pilot.cjs --confirm=REVERT_PILOT_ONLY_01_05
```

Devuelve los cinco intervalos a 900 s mediante autorización administrativa, preservando historia. Si aparece un conflicto no debe forzarse. Detener el supervisor por sí solo no revierte los intervalos.

Reversión del código del backend: **primero revertir el piloto** y comprobar la configuración, pues el actualizador verifica el estado previo completo. Después, si se autoriza:

```bash
sudo node -e 'require("/var/lib/la-plata-it-monitor-pilot/cache-jsonb-validation/promote.cjs").rollback("ROLLBACK_ISAPI_CACHE_JSONB").then(r=>console.log(JSON.stringify(r))).catch(()=>{console.error("Reversion no completada; revisar el monitor");process.exitCode=1})'
```

Ese procedimiento repone el adaptador anterior con los controles existentes, conserva esquema/historial y verifica salud. No se ejecutó una reversión en producción. Si otro administrador cambia el baseline, el procedimiento se bloquea para revisión.

## Recomendación

**No ampliar aún a otro lote.** La corrección está desplegada; el piloto 01–05 está activo, supervisado y sin fallas iniciales. Cuando termine la ventana deben revisarse cobertura por los cinco DVR, cola, p95, timeouts, relojes, grabaciones, incidencias y renovaciones de una/seis horas. Si cumple los criterios y no hay bloqueos, proponer otro lote de cinco o diez con nueva autorización; nunca ampliarlo automáticamente.

## Archivos y evidencias

- Funcional: `backend/src/adapters/recorders/hikvision/index.js`; pruebas indicadas en Etapa 1.
- `promote.cjs`, `PATCH.json`, `PACKAGE.json`, `native-tests.py`, `native.b64`, `promotion.b64`: promoción acotada y ensayo aislado, sin alterar artefactos anteriores.
- `pilot.cjs`, `watch.py`, `test-revert.cjs`: configuración administrativa, supervisor temporal y prueba sin red de reversión.
- `SERVER.json`, `NATIVE.json`, `OBSERVACION.json`, `CACHE-FIX-24H.json`, `WINDOWS-LIVE.json` y logs: evidencia técnica sin secretos.
- Los scripts copiados por la terminal incluyen dos saltos de línea finales adicionales: su comportamiento es idéntico. Los hashes reales del servidor se conservan en la evidencia; los snapshots `server-watch.py` y `server-pilot.cjs` reproducen esos bytes.
- `SHA256.json`: hashes locales. Los documentos anteriores de auditoría describen el defecto previo y se preservan como evidencia histórica; no deben interpretarse como estado posterior a esta corrección.

No se modificaron `.env`, credenciales de DVR, configuraciones internas, bases ajenas, SSH, nftables ni Nginx. No hubo push. No se introdujo monitoreo de nuevos destinos.
