# Fase 1 — Autenticación, despacho y trazabilidad

25/11/2026. Implementación exclusivamente local. Referencia: [diseño previo](../near-realtime-design-20261125/INFORME.md).

**Resultado:** correcciones implementadas y ensayadas con PostgreSQL temporal y DVR simulados. No se desplegó nada. La entrega no está aprobada para producción: faltan Ubuntu/PostgreSQL 16 y la revisión de procedencia del paquete; seis verificaciones históricas de empaquetado siguen rechazando las fuentes actuales. No se alteraron esos controles para obtener una aprobación artificial.

## Causas y correcciones

### Autenticación y sucursal 28

El filtro anterior incluía cualquier check reciente con categoría authentication, también los checks de authentication_cooldown que él mismo insertaba cada cinco minutos. Así renovaba indefinidamente el plazo de quince minutos. El corte de lectura previo encontró 288 omisiones en sucursal 28 y ninguna en los otros DVR; última hora válida del 28: 18/11 04:08:46,636 Paraguay. No se repitieron consultas de producción durante esta implementación ni se envió una petición al DVR.

El nuevo filtro admite solamente evidencia de rechazo real de los checks padre, excluye omisiones y observaciones explícitamente no ejecutadas. El deadline es `finished_at` del rechazo +15 minutos: un skip posterior no lo desplaza. Se vincula a destino y revisión de credenciales mediante hash, sin guardar secretos. Un cambio de revisión no hereda un rechazo anterior. La lectura del reloj sigue su agenda de cinco minutos y su exclusión por DVR; no hay reintentos de veinte segundos ni ráfagas nuevas de autenticación.

Un éxito autenticado nuevo del mismo vínculo puede retirar ese bloqueo, sin declarar correcto el reloj. Un HTTP 200 sin autenticación demostrada no lo retira. La compatibilidad con evidencia anterior queda acotada por fecha de credenciales y firma de destino; las omisiones anteriores nunca se usan como rechazo real. No se borran checks ni se cambia su contenido histórico.

Las nuevas observaciones distinguen `attempt_kind` (attempted/skipped/not_executed), `real_device_query`, contador físico de solicitudes cuando el transporte lo informa, contador lógico y respuesta autenticada. Si un transporte no informa suficientes datos, la consulta se marca desconocida, nunca falsamente ejecutada ni satisfactoria. Digest puede generar varias solicitudes físicas dentro de una sola lectura y sigue contando una única observación para incidencias.

### Última lectura válida

La migración aditiva 020 añade a device_clock_monitoring:

- last_valid_check_id, last_valid_observed_at y last_valid_details.
- last_http_attempt_at, distinto del intento programado existente.

Se conserva la última lectura histórica verificable con su timestamp y firma originales. Una lectura nueva solo actualiza la última válida cuando existe respuesta real y estado verified. Un cooldown, fallo de red, respuesta incompatible o reloj desconocido conserva el dato válido previo y no alimenta confirmaciones positivas. Los detalles actuales pueden seguir siendo desconocidos aunque haya una lectura válida antigua; esta no se presenta como estado actual. La API de incidencias incorpora fechas adicionales sin retirar ni renombrar campos que usa Windows r4.

### Despachador

Se reemplazó el único claim por un bucle acotado a los cupos disponibles, máximo dos reclamos por pasada. La fila global PostgreSQL sigue serializando admisión y capacidad entre instancias. Se conserva **dispatchSpacingMs=1000 por defecto**, dos cupos globales, un lease por equipo y una sola grabación simultánea. La restricción SQL usa ese presupuesto explícito; no se elevó la tasa operativa ni se activó sondeo de 60 s.

La admisión se consume solo después de reclamar un trabajo real; una cola vacía no reserva innecesariamente el siguiente segundo. La sincronización de inventario sale de la transacción con lock global y se realiza como máximo una vez por minuto, con ON CONFLICT que no sobrescribe agendas ni intervalos existentes. El claim selecciona el trabajo vencido más antiguo entre categorías elegibles; el mantenimiento no queda detrás de una prioridad rápida ilimitada.

Los trabajos que no empiezan (por ejemplo, busy) se registran y reprograman a cinco segundos, sin perder un ciclo entero de quince minutos. Ese plazo es un reintento de adquisición, **no una segunda comprobación física de falla**. Sigue sujeto a autorización, presupuesto SQL y locks. Un resultado desconocido ya obtenido no se vuelve a convertir en una lectura exitosa ni se reintenta automáticamente con otra frecuencia.

Cada claim tiene UUID y revisión de habilitación. La finalización de agenda y su traza se confirman en una misma transacción, comprobando que el token siga siendo propietario. Al vencer un lease, se busca primero un check terminado con ese mismo token: si ya se guardó, se reconcilia sin repetirlo. Si no existe, se registra abandono y se prepara una recuperación acotada. El diagnóstico conserva sus controles de lease/autorización y advisory locks; un propietario tardío no puede liberar el reclamo nuevo.

Una migración con leases antiguos activos debe evitarse: esos reclamos anteriores todavía no tienen traza nueva. El plan de despliegue exige pausa y drenaje controlados, no inventar evidencia de ejecuciones antiguas.

### PostgreSQL: presupuesto y liberación

La auditoría anterior documentó 18 rechazos por exceso de conexiones y cuatro statement timeouts alrededor de 03:05 Paraguay. No identifica qué consumidor agotó el rol en cada instante. No sería correcto afirmar que esta fase demuestra la causa de cada rechazo histórico.

El backend normal tiene un pool perezoso por instancia de aplicación; no se crea un pool por trabajo. El entrypoint protegido reserva cuatro conexiones para el proceso y una para guardias externas. Se alineó el valor genérico local, antes cinco, a cuatro. No se cambió max_connections ni ningún límite del servidor o rol real.

Los diagnósticos retienen intencionalmente una sesión SQL mientras usan advisory locks; dos cupos pueden ocupar dos conexiones. Deben presupuestarse además el dispatcher y lectores HTTP. El nuevo módulo limita la cola de adquisiciones a 32, conserva los timeouts existentes, registra espera p95 de las últimas 128 adquisiciones y clasifica errores de conexión/consulta con campos permitidos. No registra SQL, contraseñas, direcciones ni mensajes de error originales.

Se garantiza release en transacciones y se descarta una sesión si falla ROLLBACK o se pierde la conexión. Los errores SQL del trabajador se distinguen de fallos del DVR, bloquean nuevos comienzos y conservan la recuperación por lease. El presupuesto real de guardias, backups y otros consumidores del rol debe confirmarse antes del despliegue: limitar el pool del monitor no controla conexiones abiertas por otros procesos.

## Trazabilidad persistente

Nueva tabla **monitoring_executions**, con una fila por claim, vinculada por token al check padre cuando exista:

| Campo | Significado |
|---|---|
| device_id, kind, instance_id, claim_token | Equipo, tarea, instancia y reclamo único |
| scheduled_at | Vencimiento original, antes de adelantar la agenda |
| claimed_at | Reclamo confirmado en la transacción |
| started_at | Inicio del trabajador, antes de adquirir la sesión del diagnóstico |
| finished_at | Fin de la ejecución o cierre observado por recuperación de lease |
| scheduler_delay_ms, duration_ms | Espera hasta inicio y duración observada, cuando se conocen |
| outcome, reason | Claimed/running/completed/not_started/error/abandoned y motivo permitido |
| check_id | Evidencia guardada; puede faltar cuando no se inició o no se pudo persistir |
| real_device_query, request_count | true/false/desconocido y solicitudes físicas conocidas |

`completed` significa que terminó la tarea y produjo un check, **no que el DVR esté normal ni que se haya leído**. Un cooldown puede terminar con check unknown, reason authentication_cooldown, real_device_query=false y request_count=0. Un abandono sin evidencia tiene actividad de red desconocida; no se inventa una hora física de finalización ni duración. Los registros no contienen credenciales, cuerpos de respuesta ni destinos de red.

## Comparación anterior / corregido

| Aspecto | Anterior | Fase 1 |
|---|---|---|
| Cooldown | Puede renovarse con su propia omisión | Solo un rechazo real establece deadline |
| Última lectura válida | No separada del último intento en agenda | Fecha/check/detalles válidos independientes |
| Claims por pasada | Uno rígido | Hasta dos; admisión operativa sigue a 1/s |
| Cola vacía | Consume permiso de despacho | No consume permiso |
| Sincronización de agendas | Dentro del camino con lock global | Separada, sin sobrescribir configuración |
| Busy antes de I/O | Puede consumir el siguiente ciclo | Traza not_started y reintento de adquisición a 5 s |
| Caída entre resultado y finalización | Evidencia insuficiente de claim | Reconciliación idempotente por token/check |
| Pool genérico | Máximo cinco | Cuatro, alineado con el perfil protegido |
| Métricas SQL | Sin clasificación y espera acotada | Cola limitada, espera, adquisición/liberación y errores permitidos |
| Incidencias | Doble confirmación existente | Misma lógica; sin cambios en evaluate/umbrales |

## Pruebas y simulaciones

Los resultados finales y sus conteos están en los registros enlazados; no se suman suites que se solapan como si fueran pruebas diferentes.

| Ejecución | Resultado |
|---|---|
| Suite completa backend | [BACKEND-FINAL.log](BACKEND-FINAL.log): 483 aprobadas, 40 omitidas por entorno y seis rechazos de procedencia; 529 en total |
| Integración SQL aislada | [INTEGRATION-FINAL.log](INTEGRATION-FINAL.log): 102 aprobadas, cero fallos/omisiones; PostgreSQL 18.3 temporal, loopback y DVR simulados; no es Ubuntu/PostgreSQL 16 |
| Cliente Windows | [DESKTOP.log](DESKTOP.log): 242 aprobadas, cuatro integraciones opcionales omitidas, cero fallos |
| Contratos de conexiones y trazabilidad | [DATABASE.log](DATABASE.log): cuatro aprobadas; también forman parte de la suite backend |
| Repetición final tras el ajuste de auditoría de errores | [PHASE1-FINAL.log](PHASE1-FINAL.log): 13 aprobadas con SQL aislado; [CRITICAL-FINAL.log](CRITICAL-FINAL.log): nueve aprobadas. Son repeticiones, no pruebas adicionales para sumar al total |
| Simulación con cadencias actuales | [CURRENT-CADENCES.json](CURRENT-CADENCES.json): ocho casos de cuatro horas, sin red ni SQL |
| Repetición del dimensionamiento previo | [DIMENSIONAMIENTO-REPETIDO.json](DIMENSIONAMIENTO-REPETIDO.json): trece escenarios; no habilita sus cadencias propuestas |

La integración cubre deadline absoluto, skips que no lo extienden, rechazo real, cambio de revisión de credenciales, éxito autenticado posterior, HTTP 200 no autenticado que no retira el bloqueo, conservación de última lectura válida, múltiples reclamadores, dos cupos, bloqueo por DVR, busy, pérdida de PostgreSQL, statement timeout, rollback/release, rechazo real 53300 por un rol ficticio limitado, recuperación de leases con/sin check guardado, independencia de intervalos y desconexión/recuperación masiva simulada con doble confirmación. También se repitieron las integraciones existentes de 65 DVR, relojes, persistencia, incidencias, grabaciones, conectividad y cachés.

El ensayo creó una instancia PostgreSQL independiente y roles/datos exclusivamente ficticios. No se usó el PostgreSQL operativo ni las IP de sucursales. Un primer lanzador quedó esperando por handles heredados de pg_ctl; se corrigió para no capturar esos pipes, se detuvo exclusivamente ese clúster temporal y se repitió. Su directorio de diagnóstico queda conservado, detenido: `C:\Users\5200788\AppData\Local\Temp\laplata-engine-phase1-dfrzot`. Las ejecuciones posteriores detienen y limpian su propio clúster al aprobar. No se forzó la eliminación de temporales anteriores ajenos a esta fase.

En la simulación de cadencias actuales no se adelantan los generales de 300/900 s ni los relojes/grabaciones. Operación sana: ambos motores generan 4.136 inicios modelados/4 h, máximo dos simultáneos; no se atribuye una mejora ficticia de frecuencia. Ante cinco busy sintéticos, el máximo salto entre generales pasa de 1.800 s a 912 s al recuperar adquisición. Ante indisponibilidad SQL de 60 s, ambos conservan la demora inevitable: máximo 960 s entre generales. Con quince DVR lentos/desconectados se respeta el límite de dos cupos.

El modelo usa duraciones medias guardadas, resolución 100 ms y fallos sintéticos; no ejecuta el motor contra dispositivos ni mide CPU/IO reales. La repetición de los trece escenarios conserva las limitaciones anteriores: 60 s y confirmaciones a 20 s **no están implementados ni activados**; el caso masivo todavía incumple una promesa universal de dos minutos.

### Seis fallos de procedencia: no omitidos ni aprobados artificialmente

Detalle de hashes actuales/esperados: [PROVENANCE.json](PROVENANCE.json).

| Prueba | Causa identificada |
|---|---|
| alert-cards-provenance: sucesión revisada de UI | El verificador transitivo de lector espera versiones anteriores de frontend; el frontend actual no coincide con esos pins |
| dev-reader-provenance: bytes actuales | Pins de index.html, inventory-app.js y diagnostics-app.js corresponden a la revisión anterior |
| dev-reader-provenance: alteración de bytes | La aprobación inicial de esa misma cadena ya falla antes de la prueba de manipulación |
| linux-delivery-6517 | El builder exige procedencia histórica; las fuentes actuales no tienen una sucesión aprobada para ese paquete |
| linux-pilot-6518 | Mismo bloqueo transitivo de origen, sin omitir el verificador |
| native-test-provenance | La fixture de 65 equipos sí conserva su hash aprobado; falla la segunda comprobación del origen completo del paquete |

No se tocaron frontend, cliente, verificadores, pruebas históricas ni registros de aprobación para resolver estos fallos. Algunos pins son ajenos a esta fase visualmente anterior; los cambios backend nuevos también necesitan una revisión de fuentes específica. La salida no es un paquete productivo aprobable mientras esa cadena no se reconcilie de forma explícita y verificable. La validación completa con Ubuntu 24.04, Node 24 y PostgreSQL 16 también sigue pendiente; aquí se dispone de Windows/Node 22 y PostgreSQL 18.

El scheduler local ya incluía `global-interval.js`, ausente en el servidor según la auditoría. Esta fase conserva esa integración local, pero no la autoriza ni la despliega. El paquete futuro deberá reconciliar expresamente esa diferencia con la fuente instalada, evitando incorporar funcionalidades de intervalos ajenas a esta fase.

Para repetir localmente: `npm test`, `npm run desktop:test` y `node backend/scripts/test-monitoring-phase1.cjs`. Este último crea su propio clúster Windows temporal; no sirve como sustituto de Ubuntu. El ensayo nativo pendiente debe utilizar una instancia PostgreSQL 16 independiente y las variables de laboratorio exigidas por las pruebas, nunca el entorno o base del servicio productivo.

## Archivos

La lista exacta, hashes y alcance están en SOURCE-CHANGES.json. Cambios funcionales:

- `backend/src/diagnostics/service.js`, nuevos `authentication-cooldown.js` y `request-trace.js`: protección de autenticación y evidencia de consulta.
- `backend/src/diagnostics/clock-store.js`, `backend/src/incidents/overview.js`: fecha válida independiente y campos adicionales compatibles.
- `backend/src/adapters/recorders/hikvision/transport.js`: contador físico pasivo, sin endpoints nuevos.
- `backend/src/monitoring/service.js`, nuevo `execution-trace.js`, `tcp-service.js`: admisión, leases, trazabilidad y liberación segura.
- `backend/src/db/pool.js`, nuevo `observability.js`, `backend/src/config/env.js`: presupuesto y métricas SQL.
- `database/migrations/020_monitoring_execution_trace.sql`: ampliación aditiva; ningún cambio a migraciones 001–019.
- `backend/test/monitoring-phase1.integration.test.js`, `database-observability.test.js` y `backend/scripts/test-monitoring-phase1.cjs`: laboratorio y regresiones.
- Informes, verificadores de evidencia y simulaciones en esta carpeta. No se generó un paquete de despliegue ni se actualizaron atestaciones productivas.

## Despliegue futuro: condiciones y procedimiento

No ejecutar estos pasos en esta etapa. Requieren autorización posterior y todas las validaciones:

1. Reconciliar los seis controles de procedencia con una revisión de fuentes acotada, conservando predecesores y pruebas de rechazo por bytes alterados. No sustituir hashes para hacer pasar un paquete antiguo.
2. Ejecutar suite completa e integraciones sobre Ubuntu 24.04/Node 24/PostgreSQL 16 con el perfil protegido, rol limitado y presupuesto total de conexiones. Probar restore y rollback reales en entorno aislado. Medir claim/COMMIT, espera SQL, CPU, memoria, disco/WAL y crecimiento de la tabla de trazas.
3. Preparar paquete nuevo compatible con el manager instalado. Su autorización de esquema debe admitir específicamente **019→020** y sus checksums. El adaptador 018→019 no autoriza 020; no forzarlo ni reemplazar el guardián.
4. Lectura previa autorizada: estado, migraciones, intervalos exactos, control global, inventario e incidencias. Reservar cuatro conexiones del backend y presupuesto comprobado para guardias/mantenimiento; no aumentar max_connections sin evidencia.
5. Respaldo cifrado verificado y restauración probada. Conservar ejecutable/paquete anterior y atestaciones. Pausa controlada y drenaje de leases; no migrar con el motor antiguo ejecutando trabajos.
6. Aplicar exclusivamente 020 al destino validado mediante rol de migración. Conceder al rol runtime SELECT/INSERT/UPDATE solo sobre monitoring_executions y acceso necesario a las columnas nuevas de la tabla ya autorizada. El lector Dev no necesita escritura ni acceso a trazas. No dar privilegios generales nuevos.
7. Instalar mediante el manager revisado, conservar integridad/guardián/nftables/HTTPS y reiniciar únicamente el backend autorizado. Recuperar los valores previos de habilitación, sin registrar dispositivos ni cambiar intervalos. No habilitar 60 s ni confirmación rápida.
8. Observar al menos 24 h, incluyendo tareas de respaldo/guardia; verificar varias lecturas reales del reloj 28, otros DVR, cero autenticación excesiva, continuidad y traza de cada reclamo. Verificar r4 mediante consultas de datos guardados, sin diagnósticos manuales adicionales.

## Aceptación y reversión

Aceptar solo con controles de procedencia/nativos aprobados, respaldo restaurable, dos cupos/uno por DVR, admisión efectiva igual a la previa, intervalos/habilitaciones sin cambios, cero duplicados, rachas de incidencias intactas y consultas omitidas desconocidas. No aceptar nuevos rechazos 53300, crecimiento sostenido de espera/cola, pérdida de historial o guardián bloqueado. CPU/RAM/latencias deben compararse con la base real por tipo/modelo, no con los tiempos del PC de desarrollo.

Si falla un requisito crítico durante el futuro despliegue: pausar el nuevo despacho, drenar o cancelar según el cierre seguro existente, restaurar el paquete y las atestaciones anteriores y reanudar únicamente con la habilitación original. La migración 020 es aditiva: conservarla al volver al binario anterior; no hacer downmigration ni borrar trazas/historial. La tabla/columnas nuevas no son usadas por el motor anterior. Verificar previamente ese rollback en laboratorio y la compatibilidad del manager con un esquema aditivo conservado.

No restaurar rutinariamente un backup sobre la base viva: perdería información posterior. La reversión de código y agendas no requiere eliminar datos ni tocar DVR. Windows r4, su perfil DPAPI y acceso directo quedan fuera del cambio.

**Estado final:** desarrollo funcional preparado con validaciones aisladas; producción intacta. Despliegue bloqueado hasta resolver procedencia, validación nativa PostgreSQL 16 y restauración/rollback bajo el guardián real. Esperar autorización antes de modificar Ubuntu.
