# Validación real y cierre de integridad — HDD DVR 08

11/11/2026, America/Asuncion. **Sin despliegue. La detección del evento real específico continúa pendiente.** Este informe actualiza las conclusiones y resultados de `CORRECCION.md`; no constituye autorización de instalación.

## Resultado real

Se accedió por SSH a Ubuntu y se consultó exclusivamente el DVR 08 registrado, `172.168.108.8`, DS-7108HGHI-K1, firmware V4.30.204 build 240221. La ejecución satisfactoria finalizó a las **16:22:15 de Paraguay** (19:22:15 UTC). Las credenciales existentes se descifraron únicamente en memoria del servidor; no se exportaron.

Para probar la corrección sin instalarla se cargaron en memoria las fuentes locales de `managed.cjs`, `target-policy.cjs` y `hdd-events.js`. Se ejecutó la cadena real candidata `managed.transportFactory → target-policy.transportFactory → createIsapiTransport`, sin reemplazar los controles de autorización, ruta o transporte. No se modificaron las herramientas instaladas ni la configuración del servicio. La conexión PostgreSQL fue `BEGIN READ ONLY`; no se usaron los endpoints que guardan nuevas comprobaciones.

| Consulta histórica | Resultado de la consulta real | Clasificación correcta |
|---|---|---|
| Todos los logs, últimas 24 horas | HTTP 200 autenticado, MORE, 64 recibidos | Parcial; sin conclusión de ausencia global |
| `log.std-cgi.com/Exception`, siete días | HTTP 200 autenticado, OK, 2 declarados y recibidos | Búsqueda completa de esa categoría; ningún evento HDD encontrado |
| `log.hikvision.com/Exception/hdError`, siete días | HTTP 200 autenticado, NO MATCHES, 0 registros | Sin coincidencias para ese filtro; no valida su correspondencia con el texto de iVMS |

Las tres consultas usaron XML con `metaId` y atravesaron el transporte protegido corregido. La ventana de siete días fue **04/11/2026 16:22:14 a 11/11/2026 16:22:14 de Paraguay**; se transmitió con offsets UTC explícitos. Los dos registros fueron `log.hikvision.com/Exception/illlegealAccess`, del 06/11 y 10/11; no eran fallas HDD. No se paginó el historial general ni se multiplicaron consultas para buscar un evento desconocido.

## Fechas y parser

El reloj leído por la misma cadena protegida fue `2026-11-11T16:22:13-03:00`, con `timeZone=CST+3:00:00`. La primera fila real de la página general tenía `StartDateTime=2026-11-10T19:22:32Z`, que corresponde a **10/11/2026 16:22:32 en Paraguay**. No se aplicó un desplazamiento manual de tres horas a los logs.

La página real anonimizada de 64 filas se añadió como fixture: el parser interpreta todas sus estructuras y fechas sin filas no interpretables y conserva `MORE` como parcial. La normalización de la fecha se comprobó añadiendo exclusivamente un texto de error **simulado** a un descriptor de esa página; no se presenta ese texto como evidencia real del DVR.

`searchLogs` se comprobó con autorización de destino vigente en cada llamada, credenciales existentes, Digest y la VPN ya aprobada. Se conserva la distinción entre:

- Evento confirmado cuando existen tipo/texto y fecha interpretables.
- Búsqueda completa válida sin coincidencias, limitada a su filtro e intervalo.
- Búsqueda parcial o fallida, que no prueba ausencia ni recuperación y mantiene «No verificable» en la presentación existente.

## Alcance del guardián y del ensayo en memoria

La sonda no pertenece al cgroup del servicio, por lo que no puede atribuirse su autoatestación. Un primer intento fue rechazado por esa comprobación antes de contactar al DVR; no se cambió ni se desactivó el guardián.

La validación externa comprobó de lectura el recibo protegido del guardián, su vigencia, propietario/permisos mediante la función existente y los hashes de política; comprobó además que el backend estuviera activo. Los controles candidatos de autorización de destinos, comprobación SQL y ruta se ejecutaron completos, sin mocks. Un segundo problema de la sonda fue la falta de `Buffer` en su contexto JavaScript; se corrigió el arnés, sin alterar controles ni credenciales. Solo el intento posterior satisfactorio realizó estas consultas autenticadas.

Esto verifica la consulta real a través de los wrappers candidatos, **no equivale a desplegar ni a ensayar el arranque de un servicio nuevo bajo todos los controles nativos**. Las herramientas del servicio en ejecución siguen siendo las anteriores y todavía no propagan `searchLogs` hasta un futuro despliegue autorizado.

Al terminar, backend y temporizador del guardián seguían activos. No se reiniciaron servicios, modificaron DVR, guardaron checks, cambiaron tablas ni aplicaron migraciones. El monitoreo existente continuó con sus operaciones habituales. Se invalidó sudo y se cerró SSH.

## Dos bloqueos de empaquetado resueltos

Los dos fallos correspondían al mismo cambio previo de `backend/test/monitoring-65.integration.test.js`: la espera del ensayo pasó a un plazo acotado con espera de los lotes, preservando las aserciones de 65 trabajos, concurrencia dos y ausencia de duplicados. Esa revisión ya estaba documentada en `production-6542-r5/TEST-CHANGES.json`, pero el verificador histórico no conocía su procedencia.

Se añadió `backend/scripts/verify-native-test-revision.cjs` y una llamada desde `verify-client-provenance.cjs`. La única revisión adicional permitida exige simultáneamente:

1. Ruta exacta del archivo de prueba, nunca un archivo de ejecución o política.
2. Hash original 6.5.16 exacto y vínculo original documentado hacia 6.5.41.
3. Etapa y referencia de la revisión 6.5.41 correctas.
4. Hash previo exacto `14cbf03ed3898ad5c75b2769e181a70c411a28ade09492570eeeb9d14c375572`.
5. Hash nuevo fijado en código `2a499ba86546e981b9350b16d03680f2bf92bc9d4acd61f8e6e47d98fa37ca27`, coincidente con los bytes actuales y con el registro de revisión.

No se actualizaron los manifiestos históricos para que coincidieran con cualquier contenido actual. Cambiar otra fuente, el archivo probado, un hash de la revisión o su autorización anterior sigue siendo rechazado. Se añadieron pruebas negativas y se volvieron a ejecutar los empaquetadores con sus pruebas de alteración de fuentes, archivos extra y metadatos sin autorización.

Las dos pruebas históricas pasan ahora. Este reconocimiento de procedencia de una prueba no autoriza por sí solo la instalación de los cambios HDD ni reemplaza las atestaciones del servidor.

## Pruebas finales

| Ejecución | Aprobadas | Fallidas | Omitidas |
|---|---:|---:|---:|
| Suite general backend (`npm test`) | 344 | 0 | 30 |
| Suite general escritorio (`npm run desktop:test`) | 156 | 0 | 1 |
| PostgreSQL aislado, diagnósticos, incidencias, permisos, procedencia y 65 dispositivos simulados | 50 | 0 | 0 |
| Interfaz de diagnóstico en el ensayo aislado | 12 | 0 | 0 |

Las pruebas generales omiten integraciones cuando no se habilita su entorno; la selección relevante se ejecutó explícitamente con el runner aislado. Ese ensayo utilizó Node.js 22.17.1 y PostgreSQL 18.3 locales, clúster temporal en loopback y base generada `laplata_it_monitor_test_514_a604f9fac260`. Se aplicaron únicamente las migraciones existentes en ese clúster temporal; fue detenido y limpiado al terminar. La consulta real en Ubuntu se ejecutó con Node.js 24.18.1. No se afirma haber hecho un despliegue de prueba nativo nuevo con PostgreSQL 16.

Registros: `final-backend-tests.log`, `final-desktop-tests.log`, `final-isolated-tests.log`, `final-focused-tests.log`. Evidencia real anonimizada: `protected-real-validation.json`; sonda: `validate-protected.cjs`; fixture capturado: `backend/test/fixtures/hdd08-real-page.json`. Los hashes de las tres fuentes candidatas del recibo corresponden a las fuentes locales probadas.

## Comparación con iVMS y conclusión

No se obtuvo una fila identificable del aviso de iVMS con fecha, hora y origen. La referencia previa del usuario indica que es una notificación recibida en el momento; eso no demuestra que el firmware la conserve en la categoría histórica consultada ni que utilice el mismo texto.

**La consulta histórica y la interpretación de respuestas reales quedaron confirmadas. La recuperación del evento específico `HDD Read And Write Error Start` continúa pendiente.** No hay base para declarar resuelto un error intermitente, afirmar que nunca ocurrió o convertir toda la búsqueda general en «sin eventos».

Para cerrar esa confirmación se necesita contrastar una ocurrencia identificable de iVMS con un intervalo histórico acotado y validar su identificador real. Si solo se recibe mediante notificación y no se conserva en logs, hará falta investigar esa vía en otra etapa. No provocar una falla de disco para generar evidencia. No desplegar ni modificar producción en esta etapa.
