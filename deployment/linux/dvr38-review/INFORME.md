# DVR 38 — Detección e inventario

Validación: 12/11/2026. Corrección local, sin despliegue.

## Resultado y causa

El timeout anterior **no se reprodujo** en las consultas de esta investigación. No hay una traza del intento fallido que permita adjudicarlo con certeza a un endpoint concreto. No se declara resuelta una causa de red que no se observó.

Se confirmaron dos fragilidades del código anterior: el registro reutilizaba el diagnóstico completo y rechazaba la detección incluso ante un timeout opcional de HDD; no existía alternativa Streaming para descubrir canales. Además, el timeout de transporte se renovaba para cada tramo del intercambio Digest: una consulta lógica podía consumir dos veces su timeout, acumulándose dentro del plazo global de detección de 20 segundos.

La base del piloto ya contiene el DVR 38 como dispositivo 46, modelo DS-7104HGHI-F1, HTTP/80 y credenciales cifradas. No se volvió a registrar ni se cambió su inventario. Las últimas verificaciones automáticas consultadas tenían categoría `normal`; el diagnóstico general era `warning`, lo cual no equivale a un timeout de registro.

## Evidencia real de solo lectura

Se usaron el destino autorizado, las credenciales existentes recuperadas únicamente en memoria, el transporte protegido y bloqueos de dispositivo/capacidad global. Se comprobó el recibo vigente del guardián. El proceso investigador no pertenecía al cgroup del servicio; esta prueba **no sustituye** una validación de despliegue bajo ese cgroup.

| Consulta | Resultado | Duración del candidato |
|---|---|---:|
| `/ISAPI/System/deviceInfo` | HTTP 200, Digest; DS-7104HGHI-F1, V3.4.88 | 58 ms |
| `/ISAPI/System/workingstatus/chanStatus?format=json` | HTTP 404: incompatible | 37 ms |
| `/ISAPI/System/Video/inputs/channels` | HTTP 200; cuatro canales | 46 ms |
| `/ISAPI/ContentMgmt/Storage` | HTTP 200; HDD explícitamente normal, espacio libre 0 | 274 ms |
| `/ISAPI/Streaming/channels` | HTTP 200; ocho transmisiones, cuatro entradas | 60 ms |

Importante: `/ISAPI/Video/inputs/channels`, reportado como 404, **no es la misma ruta** que `/ISAPI/System/Video/inputs/channels`, que respondió correctamente en esta prueba. No se añadió la ruta abreviada ni se volvió a consultarla.

Streaming devolvió las parejas 101/102→entrada 1, 201/202→2, 301/302→3 y 401/402→4. El parser candidato obtuvo cuatro cámaras, no ocho. Se validó también la alternativa completa reproduciendo esas respuestas reales en memoria y simulando la incompatibilidad de los dos métodos previos. Esta última parte es una reproducción controlada, no evidencia de que la ruta System/Video fallara realmente.

La detección instalada original también respondió correctamente en aproximadamente 205 ms. El candidato detectó identidad, cuatro entradas y HDD normal; su consulta adicional de Streaming respondió en 60 ms. Evidencia saneada: `real-read-only.json`. No se guardaron respuestas completas, credenciales ni números de serie.

## Cambios locales

- `backend/src/adapters/recorders/hikvision/discovery.js`: detección dedicada de inventario; conserva identidad autenticada obligatoria. Canales modernos → entradas legacy → Streaming, únicamente ante incompatibilidad o formato inválido. Un error de red no se etiqueta como incompatibilidad. HDD opcional queda sin verificar ante timeout; autenticación rechazada y fallas de seguridad siguen bloqueando la vista previa. Registra etapa, ruta, categoría, HTTP y duración. No consulta eventos ni grabaciones durante el registro.
- `backend/src/adapters/recorders/hikvision/parse.js`: parser Streaming separado del diagnóstico de señal. Agrupa transmisiones por `Video.videoInputChannelID`; admite IDs convencionales cuando falta ese campo. Rechaza duplicados de transmisión, asociaciones contradictorias y estructuras inválidas. Sin cantidad fija de cámaras. No deduce señal ni grabación de una configuración Streaming.
- `backend/src/adapters/recorders/hikvision/transport.js`: añade exclusivamente el GET fijo de Streaming al conjunto permitido y un presupuesto lógico opcional que abarca ambos tramos Digest; cancela la solicitud al vencer. TLS, destinos, métodos, límites de respuesta y rechazo de redirecciones se conservan. Los diagnósticos existentes no reciben este nuevo presupuesto.
- `backend/src/inventory/discovery.js`: solicita presupuesto lógico de 2400 ms para detección; mantiene plazo global de 20 s, permisos, cifrado, confirmación explícita y bloqueos existentes. Como máximo siete consultas lógicas secuenciales; sin reintentos indefinidos.
- `backend/test/discovery.test.js`: actualiza el máximo acotado de consultas por la alternativa adicional.
- `backend/test/discovery-streaming.test.js`: regresiones de XML/JSON, cuatro/ocho/dieciséis/treinta y dos entradas, deduplicación, autenticación, cancelación, seguridad, 404 y timeouts reales con servidor HTTP simulado.
- `backend/test/discovery-streaming.integration.test.js`: circuito detección → confirmación → credenciales cifradas → cuatro canales en PostgreSQL temporal. Confirma idempotencia, rechazo de duplicados y monitoreo deshabilitado.
- Esta carpeta: sonda de investigación, evidencia, informe y registros de pruebas.

No se requieren migraciones, dependencias nuevas ni cambios de frontend. No se modificó el diagnóstico periódico, la detección de NO VIDEO, el historial, los secretos ni archivos `.env`.

## Pruebas ejecutadas

| Prueba | Resultado |
|---|---|
| Suite completa backend (`npm test`) | 361 aprobadas, 0 fallidas, 32 omitidas por requisitos de integración |
| Suite completa Windows (`npm run desktop:test`) | 156 aprobadas, 0 fallidas, 1 omitida |
| Selección con PostgreSQL temporal y DVR simulado | 22 pruebas backend aprobadas, 0 fallidas, 0 omitidas |
| Interfaz de detección en el ensayo aislado | 9 aprobadas, 0 fallidas, 0 omitidas |
| Lectura real Ubuntu → DVR 38 | Identidad, entradas, almacenamiento y Streaming validados |

Suites locales con Node.js 22.17.1; instancia PostgreSQL temporal Windows 18, puerto loopback aleatorio 60928 y base `laplata_it_monitor_test_514_c0399f0e4b85`. La instancia temporal terminó y fue limpiada por el runner. La lectura real del candidato se hizo en el Node.js del servidor Ubuntu, cargando código exclusivamente en memoria.

Repetición de pruebas locales:

```powershell
Set-Location C:\Proyectos\la-plata-it-monitor
npm test
npm run desktop:test
$env:TEST_REPLACEMENT_BACKEND_TESTS='discovery-streaming.integration.test.js,discovery.integration.test.js,discovery-streaming.test.js'
$env:TEST_REPLACEMENT_DESKTOP_TESTS='discovery.test.js'
node backend/scripts/test-replacement.cjs
```

## Estado y siguiente paso

No se instalaron archivos en Ubuntu ni se reinició el servicio. La sonda ejecutó únicamente lecturas, en transacción SQL de solo lectura, sin guardar comprobaciones o modificar DVR. El servicio continuó `active`; la sesión SSH y la autorización sudo temporal se cerraron al terminar.

La corrección está validada localmente y con respuestas del equipo real. Queda pendiente preparar y aprobar su despliegue mediante el mecanismo existente; no se actualizó el ejecutable Windows ni producción. No debe registrarse nuevamente el dispositivo 46: ya existe. Si reaparece el timeout, será necesario conservar la traza de ese intento para conocer la etapa fallida; la evidencia actual no permite reconstruir retroactivamente ese fallo.

El presupuesto lógico de detección es deliberadamente acotado. Una consulta opcional lenta permanecerá sin verificar; un timeout de identidad seguirá impidiendo registrar un equipo no validado. No se deben relajar las protecciones ni asumir que detectar transmisiones configuradas confirma cámaras con señal o grabación.
