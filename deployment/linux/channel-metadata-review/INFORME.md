# Interpretación legacy: metadatos por canal

**Implementado y validado localmente, sin despliegue.** No se modificó Ubuntu, ningún DVR, intervalos ni datos históricos. No se iniciaron consultas a dispositivos reales.

## Cambios

El parser conserva en `legacy_metadata`, dentro del resultado nuevo de cada canal:

- `res_desc`: texto original reportado, con límites de longitud y controles.
- `video_format`: formato configurado informado, independiente de señal.
- `video_input_enabled`: habilitación normalizada cuando el campo `videoInputEnabled` sea interpretable.
- `enabled_reported`: representación original reconocida de ese indicador.
- `input_port`: entrada numérica válida cuando exista.
- Fuente, versión y motivo: resolución ausente, vacía, tipo inválido, formato no validado, formato previamente validado o pérdida explícita.

Los valores ausentes o inválidos quedan nulos y se explican; no se sustituyen por datos inventados. Los textos se limitan a 96 caracteres, se rechazan controles y se omiten valores que contengan las credenciales proporcionadas al adaptador. No se copian campos arbitrarios del payload ni XML crudo. Los valores demasiado largos se descartan, no se truncan para intentar interpretarlos.

La señal mantiene exactamente sus criterios anteriores: formatos ya validados → `signal_present`, `NO VIDEO` → `no_video`, resto → `unverified`. No se amplió la lista de resoluciones válidas ni se interpretó PAL como señal. Habilitado no significa conectado, y deshabilitado no significa libre.

La habilitación legacy nueva queda **anidada como metadato**. No se añade al campo operativo `enabled` ni se utiliza para ocultar un `NO VIDEO`, cerrar incidencias o convertir un formato conocido en ausencia de cámara. Si habilitación y señal parecen contradictorias, la interfaz expone ambos datos; no se resuelve esa contradicción mediante una suposición.

El transporte no cambia. Los dos caminos que ya consultaban legacy pasan sus secretos al filtro de metadatos. No se agregaron endpoints, llamadas por canal, reintentos ni vencimientos de caché. Los resultados físicos siguen siendo frescos y la caché solo conserva identidad/compatibilidad.

## API e interfaz

Los metadatos se propagan desde el check general a:

1. La respuesta del diagnóstico y su historial.
2. `diagnostic.channels[].legacy_metadata` en el detalle guardado.
3. `cameras[].signal.legacy_metadata` para Sucursales.

Dispositivos muestra la explicación junto al estado del canal y en su detalle. Sucursales la muestra bajo la señal observada, conservando fecha y antigüedad. Se utiliza `textContent`, sin interpretar HTML del DVR.

Ejemplo simulado: «Formato de resolución aún no validado como evidencia de señal · resDesc reportado: PAL · Habilitado según el DVR · Habilitación y configuración no prueban señal, cámara instalada, canal libre ni grabación».

Los resultados antiguos sin estos campos siguen siendo compatibles. No se les atribuye que el DVR omitió un campo: se indica que no se guardaron metadatos originales para esa observación. La tabla histórica de diagnóstico conserva sus etiquetas anteriores cuando no existen metadatos.

Normal, Comprobación parcial, Sin verificar, Sin comunicación y Falla mantienen su clasificación. No se modificaron el evaluador de incidencias, rachas, confirmación doble, recuperación, grabaciones ni sus políticas.

## Antes y después

| Comparación sobre la captura normalizada anterior | Antes | Después |
| --- | ---: | ---: |
| DVR examinados | 63 | 63 |
| Canales | 304 | 304 |
| Señal confirmada | 213 | 213 |
| Sin video | 23 | 23 |
| No verificables | **68** | **68** |
| DVR con canales no verificables | 25 | 25 |

Esta comparación se hizo con fixtures y copias en memoria de los datos guardados, sin reescribirlos. La igualdad de observaciones de incidencias se comprobó para los 304 canales.

**Reducción de desconocidos demostrada: cero.** Es intencional: este cambio explica evidencia, no adivina señal. La captura histórica no contiene los valores descartados de `resDesc`/habilitación y no se pueden recuperar retroactivamente. Las próximas lecturas, una vez que se autorice publicar, podrán precisar sus motivos sin sumar consultas. No se declara que los 68 fueran PAL ni canales libres.

La simulación de 65 DVR durante 24 horas virtuales conserva el número anterior de operaciones: 93.540 en la variante sin caché y 39.520 con caché. La prueba compara estados frescos de señal/HDD, fallas y recuperaciones; cero solicitudes de red reales. El ahorro de esa simulación pertenece a la caché existente, **no a esta mejora de metadatos**.

## Pruebas

| Validación | Resultado |
| --- | --- |
| Suite backend | **427 aprobadas**, cero fallidas; 37 integraciones condicionales omitidas. |
| Suite escritorio final | **190 aprobadas**, cero fallidas; cuatro condicionales omitidas. |
| PostgreSQL local independiente | **31 backend + 18 escritorio aprobadas**, cero fallidas y cero omitidas. |
| Metadatos y señal | XML/JSON, listas de 4/8/16 canales, habilitación true/false/0/1, resoluciones ausentes/vacías/desconocidas, pérdida confirmada, registro independiente y redacción. |
| Incidencias | Observaciones idénticas al añadir metadatos; pruebas existentes de apertura/recuperación y caché pasaron. |
| Persistencia/API | Se verifica que el metadato guardado llega a la vista de cámaras y al diagnóstico detallado, y que el ciclo caliente conserva sus dos lecturas previas. |
| Interfaz | Metadatos en Sucursales como texto, sin HTML inyectado y sin POST ni consultas de diagnóstico adicionales. Compatibilidad con checks antiguos. |

El entorno PostgreSQL fue una instancia **Windows PostgreSQL 18** temporal, con base de nombre aleatorio de pruebas, puerto propio, credenciales ficticias generadas y copia del proyecto sin `.env`. No se usó PostgreSQL operativo. Los clústeres se detuvieron y se conservaron sus carpetas para revisión; `TEST-STATE.json` confirma ausencia de `postmaster.pid`. No se forzó la eliminación de temporales.

No se ejecutó el ensayo nativo Ubuntu/Node.js 24/PostgreSQL 16 ni se actualizó Tauri instalado en esta etapa. Antes de producción deben repetirse las integraciones seleccionadas sobre esa plataforma y construir/probar el cliente candidato. Las pruebas de escritorio aquí corresponden a lógica/UI aisladas, no a una instalación real nueva.

Los primeros cinco fallos de escritorio se debieron a añadir texto a celdas históricas con expectativas exactas. Se corrigió la presentación para agregar el texto en esa tabla solamente cuando existen metadatos nuevos. Las pruebas originales pasaron sin cambiar sus expectativas. Se registró la revisión de procedencia de la interfaz mediante hashes y snapshot, sin modificar aprobaciones antiguas ni desactivar controles.

## Archivos

- `backend/src/adapters/recorders/hikvision/parse.js`: extracción limitada y motivos.
- `backend/src/adapters/recorders/hikvision/index.js`: filtro de secretos al interpretar las respuestas que ya se consultaban.
- `backend/src/diagnostics/overview.js`: propagación del metadato, sin nuevas consultas SQL/ISAPI.
- `frontend/js/channel-metadata.js`: textos comunes.
- `frontend/js/diagnostics-app.js` y `frontend/js/branch-cameras.js`: detalle en Dispositivos y Sucursales.
- `backend/test/legacy-channel-metadata.test.js`, comprobaciones adicionales en `isapi-cache.integration.test.js` y `desktop/test/channel-metadata.test.js`.
- Procedencia: `verify-channel-metadata-revision.cjs`, delegación en `verify-client-provenance.cjs`, snapshot y `SOURCE-CHANGES.json` de esta carpeta.

**No se necesita migración:** los metadatos son información aditiva de nuevos `checks.details`. No se modifican enums, tablas ni registros existentes. La persistencia y las consultas actuales utilizan ese contrato JSON.

## Propuesta de publicación segura

1. Revisar este candidato y conservar su manifiesto de hashes. No reutilizar recibos nativos antiguos como si cubrieran estos archivos nuevos.
2. Ejecutar sobre Ubuntu/Node.js 24/PostgreSQL 16 aislados las pruebas de parser, persistencia, caché, incidencias y vistas. Confirmar igualdad de estados/consultas, redacción y compatibilidad histórica.
3. Construir un cliente candidato desde el frontend aprobado y comprobar en Tauri campos nuevos y respuestas antiguas, sin ejecutar ISAPI desde Windows. No reemplazar el cliente instalado antes de esa validación.
4. Con autorización de publicación, crear respaldo cifrado y verificar su integridad mediante el procedimiento existente. Publicar los tres módulos backend con manifiesto exacto, conservando guardián, atestaciones, HTTPS y release anterior. No ejecutar migraciones.
5. Validar salud e intervalos antes/después. Esperar ciclos naturales en representantes, por ejemplo 01/03/08/26, sin adelantar vencimientos ni realizar barridos. Revisar metadatos anónimos, estados y conteo de operaciones.
6. Comparar por canal las causas obtenidas y el costo de almacenamiento/payload. Ningún desconocido debe convertirse en señal o canal libre por un flag de habilitación. No sumar los cambios físicos naturales como una mejora atribuible al parser.
7. Publicar el cliente validado y conservar el anterior. No ampliar endpoints ni canales de red como parte de esta actualización.

Reversión: restaurar el release anterior y el cliente previo mediante el mecanismo protegido existente, sin borrar los metadatos nuevos ni modificar los históricos. El formato es aditivo; las versiones anteriores pueden ignorarlo. No se prepara aquí un comando que aplique cambios a producción ni un paquete declarado aprobado para instalar.

**Estado final:** implementación local validada y propuesta de despliegue preparada. Producción continúa con su versión anterior. No se requiere cambiar ninguna configuración de DVR para obtener estos metadatos.
