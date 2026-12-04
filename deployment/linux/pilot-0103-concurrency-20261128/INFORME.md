# Concurrencia del piloto 01/03 — implementación y pruebas de desarrollo

**28/11/2026, Paraguay. No desplegado. No se activó el piloto.**

La precondición atómica está implementada y validada en Ubuntu/PostgreSQL 16 aislado. El cambio inicial y la reversión utilizan el mismo recurso condicional; una versión obsoleta obtiene **HTTP 412 sin modificar configuración ni auditoría**. Un conflicto registra el DVR y requiere revisión del operador, sin reemplazar su versión por otra nueva para forzar el cambio.

Producción continúa con su código anterior: este informe no afirma que ya tenga la protección nueva. No hubo conexiones a Ubuntu de producción, consultas a DVR, cambios de intervalos reales, grabaciones, relojes, incidencias ni Windows durante esta etapa.

## Cambios

| Archivo | Función |
|---|---|
| `backend/src/monitoring/configuration-version.js` — nuevo | Versión opaca de configuración, validación estricta de If-Match y claves de operación; lectura de estado y revisión administrativa. |
| `backend/src/monitoring/service.js` | Camino condicional transaccional, comparación bajo locks e idempotencia persistida en la auditoría existente. El contrato anterior permanece disponible. |
| `backend/src/routes/monitoring.js` | Recurso `/monitoring/devices/:id/configuration`, If-Match obligatorio en su PATCH, ETag fuerte y registro seguro de conflictos. El PATCH anterior también valida If-Match cuando se proporciona. |
| `backend/test/monitoring-configuration-version.test.js` — nuevo | Versiones, campos dinámicos, validadores, autorización, CORS y compatibilidad de rutas. |
| `pilot-api.cjs` | Adaptador limitado a DVR **5/01 y 11/03**, aplicación y retorno condicional, claves persistibles, sin fallback a la API antigua. |
| `../five-minute-pilot-0103-20261128/observer.cjs` | Conserva un conflicto por DVR, lo registra/notifica y puede devolver el otro equipo cuya propiedad sigue siendo válida. |
| `native.test.cjs` | Integración con esquema real 001–020, API real por HTTPS, 63 DVR ficticios, concurrencia, fallos y ciclo completo. |

No se modificaron frontend, ejecutable, accesos directos ni perfiles DPAPI. No se añadieron migraciones, tablas o columnas al proyecto. Los archivos de migraciones continúan en **020**.

## Atomicidad y versión

Una nueva lectura de configuración devuelve una representación estática con ETag fuerte `"monitor-config-v1-…"`. Se deriva del estado relevante: dispositivo/destino, sucursal/habilitación, lifecycle, método, intervalo y revisión administrativa de `monitoring_audit`. No incorpora `next_due_at`, leases, estado observado, última comprobación o UUID de instancia, que cambian durante el monitoreo normal.

La revisión administrativa invalida también versiones anteriores cuando se vuelve al mismo intervalo (caso **900→600→900 / ABA**), cuando cambia la habilitación de la sucursal o cuando una operación global de intervalos cambia su contexto. Se usa la auditoría ya existente; no se agregó un contador de esquema.

El PATCH condicional:

1. Valida autenticación/HTTPS, cuerpo, formato de versión y clave de operación.
2. Abre transacción PostgreSQL y bloquea el dispositivo, su programación y la sucursal correspondiente.
3. Lee estado/revisión y compara la versión **dentro de esos locks**, antes de escribir.
4. Conserva las validaciones existentes de permisos, destino, credenciales y CA. No ejecuta ISAPI. Si el equipo está ocupado por una comprobación, la validación existente puede rechazarlo; no se omite ese control.
5. Actualiza habilitación/intervalo/método y auditoría dentro de la misma transacción, conservando el próximo vencimiento/lease. Devuelve la versión posterior al cambio.

La atomicidad se obtiene por los locks y la transacción; no depende de que dos GET cercanos parezcan iguales. Los caminos administrativos existentes que escriben esas filas quedan serializados por PostgreSQL. La lectura GET no bloquea ni modifica configuración.

El timeout local de espera de locks es un segundo para este camino. Un error SQL revierte toda la operación y se devuelve un error, no un éxito parcial. La prueba nativa inyectó un timeout SQL **después de actualizar el intervalo y antes de completar la auditoría** y verificó que todas las tablas quedaran iguales.

## Respuestas y compatibilidad r5

| Caso | Resultado |
|---|---|
| GET del recurso nuevo | 200, representación de configuración y ETag fuerte |
| PATCH nuevo sin If-Match | **428**, sin modificación |
| Versión vieja, débil, wildcard o inválida | **412**, sin modificación |
| Dos operaciones concurrentes con la misma versión | Una 200, otra **412**; una sola escritura/auditoría |
| Misma clave de operación con otra solicitud | 409, sin reutilizar su autorización de cambio |
| Error SQL | Rollback de la transacción; 503 sin éxito ficticio |
| Sin autorización / Dev intentando escribir | 401 / 403 según el control existente |

El cliente Windows r5 sigue usando el PATCH anterior sin If-Match: conserva su cuerpo y respuesta originales. Esa compatibilidad **no equivale a que r5 envíe una versión de su pantalla**. Sus cambios administrativos válidos actualizan la revisión y pueden provocar que una operación condicional del piloto sea rechazada, como corresponde. Si el camino anterior recibe If-Match, también lo verifica; ya no se ignora el encabezado.

El piloto usa exclusivamente el recurso nuevo, donde la precondición es obligatoria. **No utiliza el ETag débil automático del GET antiguo**, ni solicita un cambio incondicional como fallback. CORS permite los encabezados exactos necesarios a orígenes ya autorizados; no se ampliaron orígenes ni privilegios. El origen Dev continúa limitado a lectura.

## Reinicios, respuestas perdidas e idempotencia

Antes de enviar cada aplicación/retorno, deben persistirse la versión esperada y sus claves UUID. La API registra la identidad y el hash de la solicitud en `monitoring_audit.details.conditional_operation`, junto con la versión resultante, en la misma transacción del cambio.

Repetir exactamente esa operación después de perder la respuesta devuelve su resultado sin volver a escribir, incluso tras reiniciar PostgreSQL/instancia. Es un reintento idempotente, no autorización para aplicar una solicitud nueva con versión antigua. Si otro administrador cambió posteriormente la configuración, la versión ya no corresponde al resultado propio y **el reintento se rechaza con 412**.

El adaptador de reversión conserva el testigo original del cambio a 300 y nunca lo reemplaza por el ETag recién leído. La recuperación entre un COMMIT y la persistencia del recibo fue ensayada usando la API y PostgreSQL reales, sin duplicar la escritura.

## Conflictos y notificación

La API emite el evento estructurado `monitoring_configuration_conflict`, código 412 y ID numérico cuando está disponible. No registra tokens, encabezados, IP ni cuerpos de solicitud, y **no inserta auditoría SQL para una solicitud rechazada**.

El adaptador devuelve `conflict`. El observador guarda ese resultado y el evento `pilot_restore_conflict`, pasa a `blocked_requires_operator` y llama al notificador con el DVR afectado. La prueba cambió el DVR 5 a 600 mediante otro administrador: permaneció en **600**, se notificó el conflicto y el DVR 11 volvió de forma independiente a **900**.

No se crearon incidencias de monitoreo ni se enviaron emails/mensajes externos. El mecanismo preparado notifica por evento/estado del observador y journal del proceso; antes de instalar debe definirse el responsable/canal operativo que lo atienda.

## Laboratorio y pruebas

Se usó una VM local hija independiente, con red QEMU restringida y acceso SSH por loopback, sin ruta autorizada hacia los DVR. Entorno confirmado: **Ubuntu 24.04.5 LTS, Node.js 24.18.1 y PostgreSQL 16.15**. Se creó un clúster desechable propio en `/var/lib/pilot-cas-lab/pg`, puerto **56439**, base `pilot_cas_lab`; no se usó la base del monitor ni un respaldo operativo.

La base incluyó 65 sucursales, **63 DVR ficticios**, canales y sobres de credenciales ficticios. No se inició el scheduler. El contador de llamadas al diagnóstico quedó en **cero**. TLS utilizó un certificado de laboratorio explícitamente confiado por Node, sin desactivar validaciones ni instalar confianza en Windows.

| Pruebas | Aprobadas | Fallidas | Omitidas |
|---|---:|---:|---:|
| Focalizadas backend | **12** | 0 | 0 |
| Nativas, incluidas decisión/observador | **50** | **0** | **0** |
| Cliente Windows, suite JavaScript | **251** | 0 | **4** |
| Backend completo antes de cambios | 523 | **9** | 42 |
| Backend completo después | **528** | **9** | 42 |

Las 50 nativas repiten parte de las pruebas focalizadas y del observador; no se suman como si todas fueran diferentes. Los cuatro casos condicionales del cliente y las 42 integraciones generales omitidas están identificados en logs/`TEST-RESULTS.json`; no se cuentan como aprobados. No se abrió ni recompiló el cliente r5 de producción para probarlo.

**Los nueve fallos del backend son los mismos nombres que antes de empezar**, relativos a procedencia/sucesión histórica y empaquetado (`alert-cards-provenance`, `dev-reader-provenance`, `linux-delivery-6517`, `linux-pilot-6518`, `native-test-provenance`, `phase11-package` y `phase11-provenance`). No se alteraron manifiestos, paquetes anteriores o controles para hacerlos pasar. Por tanto la suite completa **no está aprobada**, aunque las pruebas funcionales de esta corrección sí lo están. Eso sigue siendo un requisito de entrega/despliegue pendiente.

### Casos nativos comprobados

- ETag estable ante nuevos vencimientos/telemetría y reconstrucción del servicio.
- 428/412 sin cambios en ninguna tabla, incluida auditoría; versiones débiles no aceptadas.
- Carrera real de dos administradores con una versión: un COMMIT y un 412.
- Cambios mediante r5/branch y ABA invalidan la versión vieja.
- Reintento idempotente sin duplicación y rechazo de reutilización con otro contenido.
- Error SQL después del UPDATE: rollback completo y reintento seguro.
- Ciclo completo **900→300→900** de 5/11 mediante HTTPS/API/observador/PostgreSQL.
- Conflicto de otro administrador: no sobrescribir 5 y recuperar 11.
- Reinicio real del PostgreSQL desechable: conserva versión/auditoría idempotente.
- Preservación de los otros 61 intervalos, grabaciones, relojes, credenciales e incidencias ficticias.
- Contrato r5 sin encabezados nuevos; CORS Dev y falta de autorización siguen bloqueando escrituras.

La base temporal quedó detenida por el procedimiento de pruebas y se verificó con pg_ctl. Después se apagó únicamente la VM hija; QEMU terminó con código 0. Su disco se conserva sin borrar laboratorios anteriores. `NATIVE-ENV.log` contiene los hashes exactos de ocho archivos ejecutados, comparados con los locales.

## Pendientes para autorizar el piloto real

1. Resolver las inconsistencias de procedencia/empaquetado y generar un candidato protegido con estas fuentes exactas y evidencias; no reutilizar la atestación del backend anterior ni un manifiesto que no incluya el módulo nuevo.
2. Preparar/ensayar la actualización **solo de código sobre esquema 020** mediante el procedimiento existente, incluyendo guardián, HTTPS, arranque y reversión de código. No se requiere una migración nueva por esta solución, pero eso no autoriza saltar los controles del actualizador.
3. Obtener autorización específica para desplegar esa corrección. **No se desplegó en esta etapa.** Tras instalarla, comprobar en lectura que el recurso nuevo/protocolo están presentes y que r5 conserva su acceso.
4. Integrar el colector/ejecutor aprobados con `pilot-api.cjs`, persistir claves/testigos antes de enviar y validar sus rutas/permisos, exclusión del observador y unidad de 24 h. El núcleo y el ciclo de laboratorio no son un timer productivo instalado.
5. Revalidar autorización, respaldo/custodia, identidades y nueva línea base inmediatamente antes de activar. Aprobar alcance 01/03, límites, operador de conflictos y retorno a 900 al finalizar. No cambiar los demás intervalos o reglas.

**El bloqueo de If-Match quedó resuelto en desarrollo y laboratorio. El despliegue y la activación permanecen pendientes de los controles anteriores y de autorización.**

## Archivos y reproducción local

- `PROTOCOL.md`: contrato condicional y secuencia del piloto.
- `BASELINE.log`, `BACKEND.log`, `DESKTOP.log`, `FOCUSED.log`, `NATIVE-FINAL.log`, `TEST-RESULTS.json`: resultados sin secretos.
- `native-src.tar`, `RUN-NATIVE.sh`, `REPEAT-NATIVE.sh`: exclusivamente laboratorio. El test exige hostname `monitor-phase11-lab`, variable `PILOT_CAS_LAB=1`, base `pilot_cas_lab` y puerto 56439; no ejecutarlos en producción.
- `SHA256SUMS.txt`: fuentes nuevas/modificadas, documentos y evidencias. No otorga permisos de instalación.

```powershell
node --test backend/test/monitoring-configuration-version.test.js backend/test/monitoring.test.js backend/test/monitoring-persistence.test.js backend/test/global-interval.test.js
npm run desktop:test
```

No se modificaron `.env`, claves reales, paquetes anteriores ni el acceso directo de producción. No hubo push.
