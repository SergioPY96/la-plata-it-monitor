> Estado actualizado: consultar [VALIDACION-FINAL.md](VALIDACION-FINAL.md). La consulta con datos reales fue validada y los dos bloqueos de procedencia quedaron resueltos localmente. El evento HDD específico sigue pendiente de confirmación.

# Corrección local de compatibilidad HDD — DVR 08

Fecha: 11/11/2026. **Preparada y probada localmente; no desplegada.** Sin migraciones nuevas, consultas a DVR reales, cambios en Ubuntu ni actualización del ejecutable Windows en esta etapa.

## Resultado y límite de la validación

La corrección permite ejecutar la consulta histórica con el XML aceptado durante la investigación e interpretar su estructura real. Distingue una búsqueda válida sin coincidencias HDD de una respuesta incompleta, desconocida o fallida, y conserva eventos confirmados aunque otros registros no sean interpretables.

**Todavía no permite afirmar que este modelo exponga exactamente el aviso `HDD Read And Write Error Start`.** La investigación anterior recuperó dos excepciones de acceso y ningún evento HDD en el intervalo contrastado. La prueba positiva usa explícitamente contenido simulado dentro de la estructura observada; no se presenta como una captura real del error.

No se agregaron equivalencias especulativas para identificadores propietarios como `hdError`. Un nombre relacionado con HDD que no tenga interpretación suficiente deja el resultado parcial y la interfaz en «No verificable». El código diferencia `disk_error` genérico del evento específico `read_write_error`.

## Cambios

| Archivo | Corrección |
|---|---|
| `backend/src/adapters/recorders/hikvision/hdd-events.js` | XML `metaId`, descriptor anidado, validación y clasificación conservadora |
| `deployment/linux/production-6530/tools/target-policy.cjs` | Propaga `searchLogs` con `assertDatabaseTarget` antes de cada solicitud |
| `deployment/linux/production-6530/tools/managed.cjs` | Propaga `searchLogs` con la misma comprobación de destino/transporte existente; mantiene delegación a target-control |
| `backend/test/hikvision-hdd-events.test.js` | Adapta expectativas al XML compatible y al tratamiento parcial de registros inválidos |
| `backend/test/hdd08-compatibility.test.js` | Ocho pruebas de compatibilidad, transporte y clasificación |
| `backend/test/fixtures/hdd08-historical.xml` | Reconstrucción anonimizada de los descriptores de excepciones realmente observados |

No se tocaron paquetes aprobados ni snapshots de otras etapas. Los dos archivos de herramientas modificados son las fuentes locales del perfil target-control; no se copiaron sobre las herramientas instaladas del servidor.

## Comportamiento

- Consulta fija: POST `/ISAPI/ContentMgmt/logSearch`, de lectura. Usa `<metaId>log.std-cgi.com</metaId>`, ventana UTC de 24 horas y máximo 100 resultados en una página. Se conserva un formato `legacy` explícito para compatibilidad, sin reintentos automáticos de autenticación.
- Lee `matchList/searchMatchItem/logDescriptor` con `metaId`, `StartDateTime` y texto explícito `infoContent` cuando existe. Mantiene los formatos planos anteriores.
- Conserva `localId` como identificador de origen del log, sin asumir que identifica un disco o una cámara. Las huellas de registros planos anteriores conservan su composición.
- Rechaza fechas imposibles, fechas sin offset, estados de búsqueda desconocidos, contadores ausentes y listas ambiguas. Una respuesta malformada no prueba ausencia de eventos.
- Una fila no interpretable no elimina los eventos confirmados de otras filas; impide declarar completa la búsqueda.
- `MORE` siempre queda parcial. No se añadió paginación ni se incrementaron solicitudes, concurrencia o plazos en esta corrección puntual. Un error fuera de la página consultada puede quedar sin verificar.
- Las comprobaciones de destino registrado, autorización vigente, VPN/HTTPS y ruta siguen ejecutándose mediante los mismos controles. Una revocación entre llamadas bloquea la siguiente consulta antes del envío.
- No cambia las reglas de incidentes ni toma `status=ok` del HDD como recuperación de un error histórico. La presentación existente conserva «No verificable» para búsquedas parciales o fallidas.

## Pruebas

| Ejecución | Resultado |
|---|---|
| Compatibilidad, HDD, transporte y políticas de destino | 21 aprobadas, 0 fallidas |
| PostgreSQL temporal + diagnósticos e incidencias simuladas + autorización/revocación | 39 aprobadas, 0 fallidas, 0 omitidas |
| Interfaz de diagnóstico en el ensayo aislado | 12 aprobadas, 0 fallidas |
| Suite completa de escritorio | 156 aprobadas, 0 fallidas, 1 omitida |
| Suite general backend | 335 aprobadas, 2 fallidas, 30 omitidas |

El ensayo PostgreSQL utilizó el runner existente: clúster temporal independiente en loopback, puerto dinámico, base generada `laplata_it_monitor_test_514_*`, credenciales ficticias y simuladores. Aplicó las migraciones existentes únicamente en ese clúster y lo detuvo y limpió al finalizar. Entorno local: Node.js 22.17.1, PostgreSQL 18; no se presenta como un ensayo nativo Ubuntu/PostgreSQL 16.

Los dos fallos de la suite general pertenecen a `linux-delivery-6517.test.js` y `linux-pilot-6518.test.js`. El verificador histórico detecta exclusivamente `backend/test/monitoring-65.integration.test.js`, cuyo cambio previo está documentado en `production-6542-r5/TEST-CHANGES.json`. Ese archivo no se modificó en esta corrección. No se alteraron el verificador, los hashes ni las atestaciones para conseguir que los empaquetadores aprueben. Estos controles deben reconciliarse formalmente antes de una futura entrega; **no se declara toda la suite aprobada**.

Registros: `correction-focused-tests.log`, `isolated-postgres-tests.log`, `desktop-tests.log` y `backend-tests.log`. `LOCAL-CHANGES.json` contiene los hashes de los seis archivos de código/pruebas; es un inventario local informativo y no una autorización de instalación.

## Reproducción

Desde la raíz del proyecto, sin cargar secretos:

```powershell
node --test backend/test/hdd08-compatibility.test.js backend/test/hikvision-hdd-events.test.js backend/test/hikvision-hdd-transport.test.js backend/test/target-control.test.js
npm run desktop:test
$env:TEST_REPLACEMENT_BACKEND_TESTS='hdd08-compatibility.test.js,hikvision-hdd-events.test.js,hikvision-hdd-transport.test.js,diagnostics.integration.test.js,alerts.integration.test.js,target-control.integration.test.js'
$env:TEST_REPLACEMENT_DESKTOP_TESTS='diagnostics.test.js'
node backend/scripts/test-replacement.cjs
```

El último comando requiere PostgreSQL local disponible para crear su clúster temporal; nunca apunta al PostgreSQL de Ubuntu. Las direcciones corporativas de las pruebas son datos de autorización simulados: el servidor HTTP de la nueva prueba escucha exclusivamente en loopback.

## Qué falta para confirmar la detección del aviso real

Antes de desplegar: reconciliar la procedencia de fuentes del paquete y generar las atestaciones de las herramientas mediante el mecanismo autorizado; no reemplazar archivos protegidos manualmente.

Después, en otra etapa autorizada, contrastar una búsqueda histórica acotada alrededor de una ocurrencia real registrada por iVMS, conservando payload anonimizado, tipo de evento y hora. Si el firmware solo lo emite por notificación y no lo conserva en logs, la búsqueda histórica no podrá garantizar su detección: se necesitará investigar por separado el flujo en vivo, que continúa sin validar. No provocar errores de disco para probarlo.

**Conclusión:** compatibilidad de consulta y parser probada de forma aislada; clasificación conservadora y controles preservados. La detección del evento exacto del DVR físico permanece pendiente de evidencia. No desplegar todavía.
