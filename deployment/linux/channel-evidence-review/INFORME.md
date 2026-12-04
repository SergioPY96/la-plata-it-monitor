# Recolección temporal de evidencia de canales ISAPI

**19/11/2026 — Implementación local validada, sin despliegue ni activación en Ubuntu.** No se contactaron DVR reales, no se modificaron intervalos, reglas de incidencias, credenciales ni archivos `.env`. La base operativa no se utilizó.

## Qué se implementó

Una captura opcional sobre la respuesta de `/ISAPI/System/workingstatus/chanStatus?format=json` que **ya consulta** un diagnóstico automático. El gancho se ejecuta después de la interpretación operativa, tanto ante éxito como ante error. No llama al transporte, no cambia la elección de rutas, no adelanta el vencimiento de compatibilidad y no inicia trabajos.

Se conserva la programación existente: si la caché evita una consulta moderna, tampoco se genera evidencia. Las consultas modernas que ya ocurrían en ciclos automáticos —incluidas reevaluaciones y alternativas existentes— pueden producir una entrada. Las consultas manuales, detección/registro, legacy, HDD, hora y búsquedas de grabación no se capturan.

No se modificó `parse.js`, no se añadió PAL/Lite a la lista de señal y no existe reclasificación automática. Las excepciones de la captura no cambian el resultado, sus reintentos ni las incidencias.

## Información guardada

El registro contiene únicamente:

- Instante del servidor y caducidad de la entrada.
- Seudónimo del dispositivo mediante HMAC con clave aleatoria solo en RAM. No contiene ID, sucursal, nombre, serial ni dirección del equipo. La consulta administrativa por ID permite recuperar las entradas correspondientes sin guardar ese ID en ellas.
- Modelo de una lista cerrada de las familias estudiadas, firmware con formato de versión restringido y origen del perfil (observado, caché o inventario). Otros valores quedan como `other`; no se copian textos arbitrarios.
- Código y clase HTTP cuando estén disponibles; tipo de contenido normalizado, sin parámetros ni otras cabeceras.
- Categoría operativa de la respuesta y categoría técnica de captura.
- Raíces conocidas, tipos JSON/XML, cardinalidades limitadas y muestras por canal de campos permitidos. Los IDs se restringen a números de canal, los flags a un conjunto pequeño de valores y las resoluciones a grafías conocidas. Otros valores quedan como `other`.

Las muestras conservan la diferencia entre `0`, `"0"`, `false` y `"false"`, y entre una raíz como arreglo u objeto. Esto permite estudiar casos que el parser moderno rechaza, sin cambiar todavía su semántica.

**No se guardan cuerpos completos**, cabeceras Authorization/WWW-Authenticate, contraseñas, tokens, nombres de personas, direcciones privadas, URIs, grabaciones ni campos desconocidos. Tampoco se recorre el contenido de contenedores desconocidos para buscar IDs personales. Se omiten atributos XML y se rechazan DTD/entidades. Hay redacción adicional contra las credenciales usadas durante la operación, incluida su rotación.

La respuesta recibida existe transitoriamente en el transporte como antes. Para los errores se usa un `WeakMap` interno y acotado, consumido una sola vez; no se agrega el cuerpo al error serializable, al check ni al log. La representación persistida en el búfer se construye mediante listas permitidas, no por sustitución de contraseñas en XML crudo.

## Límites, retención y acceso

| Control | Límite / comportamiento |
| --- | --- |
| Estado inicial | Deshabilitado. |
| Ventana de captura | Fecha UTC absoluta explícita, como máximo 24 h hacia adelante. |
| Reinicio | La misma fecha no se renueva; si expiró, no captura. El búfer anterior se pierde. |
| Retención de cada registro | 24 h desde la captura, medida con reloj monotónico. |
| Purga | En lectura/escritura y limpieza de RAM cada 60 s; el temporizador no consulta dispositivos ni PostgreSQL y no mantiene vivo el proceso. |
| Registros | Máximo 256 por proceso. Se descartan los más antiguos al alcanzar límites. |
| Tamaño global | Máximo 1 MiB de datos serializados; no se presenta como un límite exacto del heap de Node. |
| Por registro | Máximo 8 KiB serializados. Si no cabe, se descarta y aumenta un contador. |
| Cuerpo para analizar | Máximo 16 KiB; por encima se registra solo que el tamaño impidió el análisis. |
| Recorrido | Máximo 2.048 nodos, profundidad 10, 32 muestras y ocho raíces. |
| Presupuesto de análisis | 5 ms de recorrido cooperativo; se abandona si se supera. El parseo previo está acotado por tamaño y no es una garantía de tiempo real. |
| Consulta administrativa | Máximo 50 registros por página; respuesta `Cache-Control: no-store`. |
| Disco, PostgreSQL e historial | No se escriben evidencias allí; no hay migración ni tabla nueva. |

La ventana de captura y la retención son distintas: si se capturó al final de una ventana de 24 h, esa entrada puede permanecer hasta 24 h más. La purga física de RAM puede demorarse hasta el siguiente tick de 60 s, mientras que una lectura ya excluye entradas vencidas. El reloj monotónico evita extender la retención ante un retroceso de la hora del sistema.

Al cerrar el búfer se eliminan sus registros y se borra su clave de seudonimización. Los seudónimos no se mantienen entre reinicios ni se pueden correlacionar de forma estable entre instancias. Un administrador puede exportar manualmente información saneada; este cambio no realiza exportaciones ni crea archivos automáticos.

## Diferencias técnicas de respuesta

Se distinguen `valid`, `incompatible`, `empty`, `malformed`, `incomplete`, `incomplete_schema`, `unrecognized_schema`, `unrecognized`, `authentication`, `device_response`, `size_limited`, `analysis_limited` y `unavailable`.

- `valid` indica estructura aceptada dentro de este diagnóstico técnico; **no confirma señal ni un DVR sano**.
- `unrecognized_schema` permite ver raíces, tipos y flags permitidos de una respuesta rechazada por el parser actual. No significa que ya se conozca la interpretación correcta.
- `incompatible` conserva una incompatibilidad explícita; un fallo de comunicación o autenticación no se transforma en ella.
- `incomplete` identifica interrupción de la respuesta; `incomplete_schema`, datos estructurales sin campos suficientes para estudiar señal.
- Los límites producen categorías explícitas, nunca un intento adicional para completar la muestra.

## Acceso administrativo

Se agregó **GET `/api/devices/:id/channel-evidence?limit=20&offset=0`** dentro del router existente de diagnóstico. Hereda autorización administrativa/sesión vigente, exigencia HTTPS remota, CORS con orígenes exactos, errores genéricos y validación del ID. No admite destinos, tokens por query ni parámetros para forzar consultas.

Esta lectura solo examina RAM (`read_only=true`, `network_requests=0`). Si la captura está deshabilitada o vencida, lo comunica expresamente. Un búfer vacío no implica ausencia de problemas o compatibilidad del DVR. No se creó un endpoint público de activación ni se ampliaron permisos de usuarios.

## Activación futura y compatibilidad con el perfil Linux

El backend genérico reconoce las opciones de servidor `ISAPI_CHANNEL_EVIDENCE_ENABLED=true` e `ISAPI_CHANNEL_EVIDENCE_UNTIL=<fecha UTC absoluta>`. Si falta la fecha, está mal formada o supera 24 h, queda deshabilitado y la API indica el motivo. No se cambiaron variables del equipo ni archivos de configuración durante las pruebas.

**No agregar esas opciones a ciegas al archivo de entorno del servicio 6.5.18.** Su cargador usa una lista cerrada y actualmente no incluye estas claves. Antes del despliegue debe validarse una incorporación explícita al perfil protegido, o una inyección del almacén desde su entrada autorizada, con las atestaciones correspondientes. No se cambió esa lista ni se propone eludirla mediante overrides no revisados.

Se revisaron las fábricas protegidas locales de etapas posteriores: pasan las opciones al transporte y preservan la misma promesa/error. Falta comprobar ese recorrido con el tooling exacto instalado en Ubuntu; no se declara validado nativamente por haber pasado el transporte genérico.

## Validación aislada

| Prueba | Resultado |
| --- | --- |
| Suite backend completa final | **453 aprobadas**, cero fallidas; 37 integraciones condicionales omitidas en esa ejecución general. |
| Pruebas nuevas del recolector | **11 aprobadas**, incluidas en la suite completa. |
| PostgreSQL temporal independiente, integración de servicio/programador/credenciales/incidencias | **30 aprobadas**, cero fallidas/omitidas; PostgreSQL 18 local, no Ubuntu/PostgreSQL 16. |
| Frontend existente sobre la copia aislada | **2 aprobadas**, cero fallidas/omitidas. No se construyó ni actualizó Tauri. |
| Respuestas de modelos/firmwares de la auditoría | 63 dispositivos, comparación completa con y sin captura; estados idénticos en 304 canales. |
| Digest real contra servidor ficticio loopback | Dos intercambios con captura deshabilitada y dos con captura habilitada: sin solicitudes extra. Incluye 404 e interrupción del cuerpo. |
| Anonimización | Marcadores de contraseña, token, IP, nombre, URI, campos anidados y parámetros MIME ausentes del registro saneado. |
| Acceso | Rechazo sin credenciales, origen no permitido, HTTP remoto simulado y paginación inválida; `no-store` y lectura sin dispositivos. |
| Retención y fallos | Límites, descarte, expiry absoluto, TTL monotónico, rollback horario y excepción del recolector sin alterar diagnóstico. |

El ensayo PostgreSQL creó una copia sin `.env`, credenciales ficticias, clúster y base temporales con el arnés existente. Comprobó que las evidencias **no aparecen en `checks.details`**, que las consultas calientes siguen siendo canales legacy/HDD, que los manuales no capturan y que la rotación autorizada de credenciales mantiene el comportamiento previo de caché. Conservó el intervalo simulado y las aperturas/recuperaciones 2/2. No se utilizó ni restauró la base operativa.

El clúster de pruebas quedó detenido. Sus artefactos se conservaron en `C:\Users\5200788\AppData\Local\Temp\laplata-replacement-514-wCnkDM`; no se forzó la eliminación de archivos temporales.

### Costo medido

En 650 pares de diagnósticos simulados distribuidos sobre los perfiles de 65 DVR:

- Media sin captura: **0,219 ms**; con captura: **0,303 ms**.
- p95 sin captura: **0,370 ms**; con captura: **0,474 ms**.
- Media del recolector: **0,078 ms** por captura.
- Mismas cinco solicitudes lógicas del caso frío; **cero solicitudes adicionales**.

Son tiempos locales de mocks, no latencia real de red ni p95 de producción. El trabajo de captura solo aparece cuando ya existe la consulta moderna; los ciclos calientes sin ella no analizan un cuerpo adicional. No se afirma una mejora de rendimiento, sino un costo pequeño en el ensayo que debe comprobarse nativamente antes de publicar.

## Estados, incidencias e historial

La comparación local con el snapshot del 19/11 conservó **214 con señal, 21 sin señal y 69 desconocidos**, sin diferencias con/sin captura en resultado, intentos, caché ni evidencia del evaluador de incidencias. Las 21 pérdidas continúan como fallas; se mantienen las reglas de doble confirmación, las incidencias previas y la recuperación pendiente.

Las respuestas modernas simuladas usadas para comprobar esquemas alternativos **no son capturas reales de esos modelos**. Los metadatos reales se usaron para reproducir las respuestas legacy y mantener estados; todavía no existe evidencia moderna real suficiente para resolver PAL/Lite. Esta implementación prepara su recolección segura, no su reclasificación.

## Archivos

- Nuevo: `backend/src/diagnostics/channel-evidence.js`.
- Modificados: `backend/src/adapters/recorders/hikvision/transport.js`, `index.js`, `backend/src/diagnostics/service.js`, `backend/src/routes/diagnostics.js`.
- Pruebas: nuevo `backend/test/channel-evidence.test.js` y extensión de `backend/test/isapi-cache.integration.test.js`.
- Sin cambios: parser operativo, evaluador de incidencias, frontend, migraciones, intervalos y `.env`.

## Condiciones antes de publicar

1. Revisar el manifiesto y la política de retención/acceso. Aprobar un vencimiento absoluto concreto y el responsable de la captura.
2. Validar en Ubuntu/Node.js 24/PostgreSQL 16 aislados con el perfil Linux exacto, incluidas opciones de transporte protegido, cargador de configuración y atestaciones. No debilitar guardián, TLS, nftables ni permisos para activar el registro.
3. Generar candidato versionado y respaldo/reversión con el procedimiento existente. No requiere migración; conservar release anterior.
4. Si se autoriza, abrir una ventana temporal, esperar reevaluaciones naturales y consultar únicamente el endpoint administrativo. No adelantar la caché ni ejecutar diagnósticos masivos para obtener datos.
5. Comparar operaciones/duración y verificar descarte/retención. Cerrar la ventana al vencer; una revocación anticipada requiere desactivar la configuración aprobada y un reinicio controlado, o cerrar el almacén mediante la integración interna autorizada.
6. Revisar la evidencia saneada antes de proponer cambios de interpretación. La ausencia de evidencia puede significar caché, límite, expiración o pérdida por reinicio; no una conclusión física sobre las cámaras.

**Estado final: candidato local implementado y validado en entorno aislado. No desplegado ni activado en Ubuntu; no se generó paquete instalable ni se realizó push.**
