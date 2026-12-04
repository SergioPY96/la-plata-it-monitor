# Detector de grabación interrumpida — desarrollo, 28/11/2026

Implementación local basada en `../recording-interruption-design-20261127/`. **No desplegada ni conectada al programador operativo.** Se preparó el motor de evidencia y un observador en sombra deshabilitado por defecto. No se consultaron DVR reales, PostgreSQL ni Ubuntu; no se cambiaron Windows, intervalos, incidencias o históricos.

## Archivos y alcance

| Archivo nuevo | Función |
|---|---|
| `backend/src/diagnostics/recording-interruption.js` | Validación de política/evidencia, clasificación por canal, doble confirmación y recuperación. Funciones puras, sin SQL/red. |
| `backend/src/diagnostics/recording-evidence.js` | Adaptador experimental que observa las respuestas del algoritmo de búsqueda existente. Conserva cobertura, segmentos e identificadores opacos en RAM, sin devolver XML, URLs de reproducción ni credenciales. |
| `backend/src/monitoring/recording-interruption-shadow.js` | Autorización inyectada, lista explícita de dispositivos, vencimiento y registro acotado en RAM. Emite solamente `would_open` y `would_resolve`. |
| `backend/test/fixtures/recording-interruption.js` | Políticas y respuestas completamente ficticias. Los IDs 91008/91009/91065 no son IDs operativos. |
| `backend/test/recording-interruption.test.js` | 39 pruebas de clasificación, transporte simulado, confirmaciones y límites. |
| `replay.mjs` | Ensayo reproducible local, casos 08/09/65 y 65 DVR/304 canales sintéticos. |
| `verify-results.mjs` | Compara la suite previa y posterior y verifica referencias locales R7/Windows r5. |

Se compararon **69 archivos existentes de `backend/src` con el release local R7: ninguna diferencia**. Los módulos nuevos no se importan desde el servicio operativo. No se modificaron el evaluador de incidencias, las migraciones, los endpoints, el transporte protegido, el planificador ni sus límites. No se generó un paquete de producción.

## Reglas implementadas

1. Política backend verificada por dispositivo, canal, destino, modelo, firmware y perfil horario. Calendario expandido a UTC, sin solapamientos y con vigencia máxima de 24 h. Programación desconocida o excepciones no resueltas: **No verificable**.
2. Evidencia automática con búsqueda real, autenticación, ventana y cobertura completas para el tramo evaluado. Timeout, resultado parcial, perfil discordante, error de reloj, semántica de segmentos no certificada o respuesta reutilizada: **No verificable**. No actualiza la última evidencia válida ni confirma recuperación.
3. Continua: comprobar la cola actualmente exigible, descontando el margen de maduración. Solo una ausencia suficientemente larga y completamente consultada constituye observación de fallo. Un hueco antiguo con grabación actual no vuelve a abrir una interrupción actual.
4. Movimiento: la ausencia sin actividad demostrada no es fallo. Un segmento reciente acredita grabación, sin afirmar continuidad. Si existe una obligación madura por movimiento, se exige su enlace y cobertura; otro segmento no sustituye al esperado.
5. Eventos: se requiere disparador auténtico, fechado, vinculado al canal y dentro de la franja. Sin ese enlace no se declara incumplimiento ni recuperación. La cobertura del registro de actividad también debe ser verificable.
6. Dos lecturas independientes y consecutivas para `would_open`. Check repetido/antiguo y UUID de búsqueda reutilizado no confirman. Se conservan los últimos 64 UUID por canal; este filtro acotado complementa la procedencia del consumidor confiable, no sustituye autenticación ni el cursor persistente operativo.
7. Recuperación: dos lecturas nuevas, segmentos posteriores al límite de la falla y extremo de grabación que avance entre lecturas. No recupera por HDD `ok`, señal presente, falta de movimiento, deshabilitación del calendario ni un segmento antiguo. Un resultado desconocido interrumpe la secuencia de confirmación y mantiene la condición abierta.
8. Cambio real de destino, firmware, política o perfil reinicia las confirmaciones. Opcionalmente un normalizador confiable puede aportar `semanticScheduleHash` para distinguir una expansión UTC móvil de un cambio de programación; si no existe se reinicia conservadoramente al cambiar la expansión.

La señal de cámaras y el estado HDD siguen siendo datos independientes. El detector no atribuye automáticamente una ausencia a cámara o disco. `gapStartedAt` señala el límite observado; si la ventana entera estaba vacía se marca como cota, no como hora exacta del inicio físico.

Los valores de los fixtures —ausencia 3.600 s, maduración 60 s, recuperación 300 s y ciclos de una hora— son **parámetros de simulación**, no cambios aplicados ni valores certificados por firmware. No se promete detección instantánea con ciclos horarios.

## Ensayo y resultados

Entorno realmente utilizado: Windows local, **Node.js v22.17.1**. No se ejecutaron pruebas nativas Ubuntu/Node 24/PostgreSQL 16 en esta etapa.

| Ejecución | Aprobadas | Fallidas | Omitidas |
|---|---:|---:|---:|
| Suite completa antes de añadir los módulos | 484 | 9 | 42 |
| Suite completa después, 574 pruebas | 523 | 9 | 42 |
| Suite específica nueva | **39** | **0** | **0** |

`TEST-RESULTS.json` comprueba que los nueve nombres de fallos y las 42 omisiones coinciden exactamente con la línea base. La suite completa **no está aprobada**; no se desactivaron verificadores, cambiaron pruebas históricas ni reescribieron manifiestos para ocultarlo.

| Fallo previo, conservado | Evidencia del error |
|---|---|
| `alert-cards-provenance.test.js`: reviewed alert UI… | Verificación de procedencia devuelve `false`, esperado `true`. |
| `dev-reader-provenance.test.js`: new Dev reader client succession… | Verificación de sucesión devuelve `false`, esperado `true`. |
| `dev-reader-provenance.test.js`: every reviewed source… | Verificación de sucesión devuelve `false`, esperado `true`. |
| `linux-delivery-6517.test.js`: entrega nueva… | `Fuentes distintas de 6516: revisar antes de entregar`. |
| `linux-pilot-6518.test.js`: entrega y herramientas… | Mismo control de fuentes 6516. |
| `native-test-provenance.test.js`: reviewed 65-device fixture… | Mismo control de fuentes 6516. |
| `phase11-package.test.js`: package is reproducible… | `Source succession mismatch`. |
| `phase11-provenance.test.js`: source succession… | `Source succession mismatch`. |
| `phase11-provenance.test.js`: runtime succession… | `Source succession mismatch`. |

Estos son bloqueos locales preexistentes de procedencia/empaquetado. Su causa raíz individual no se corrigió dentro de este cambio de detector; no equivalen a una validación negativa del algoritmo nuevo, pero impiden presentar una entrega integral como aprobada. Las trazas exactas constan en `BASELINE.log`, `FULL-SUITE.log` y `TEST-RESULTS.json`.

Las 42 integraciones opcionales conservan sus condiciones de omisión: no se habilitó `TEST_REPLACEMENT_E2E` ni se suministró una base de pruebas. No se utilizó la base de producción como sustituto. La lista individual figura en `TEST-RESULTS.json`; no se cuentan como pruebas aprobadas.

### Casos simulados

- **65:** segmentos válidos y comparación del número de operaciones con/sin adaptador: iguales. Secuencia continua hipotética: dos ausencias → `would_open`; dos segmentos posteriores y crecientes → `would_resolve`. Movimiento sin actividad: No verificable para interrupción, sin alerta.
- **08:** timeout simulado tras una consulta, sin reintentos nuevos ni cobertura inventada. No abre ni recupera una interrupción.
- **09:** timestamps locales y de protocolo probados por separado. Perfil discordante: No verificable; perfil ficticio validado: normalización correcta. No se aplicó un perfil al DVR ni al monitor real.
- **Eventos:** obligaciones vinculadas, ausencias y recuperaciones; enlace desconocido, registro incompleto, disparador futuro/contradictorio y silencio no prueban fallo.
- **Regresión:** misma evidencia, checks fuera de orden, paginación `MORE` sin cobertura completa, datos no autenticados/en caché, medianoche y calendario mixto, HDD/señal independientes, límites, revocación, expiración sin otra consulta y exportación sin cuerpos/secretos.

`REPLAY.json`: **65 DVR, 304 canales, cuatro ciclos virtuales, 1.216 evaluaciones, 304 aperturas y 304 recuperaciones hipotéticas, cero duplicados, cero escrituras y cero solicitudes de red**. Registro final: 256 entradas, 62.976 bytes. Vencimiento: borra registros y estados. Se midieron aproximadamente 93 ms y 1,31 MB de variación de heap en una ejecución local; son orientativos, no dimensionamiento nativo ni memoria máxima garantizada.

## Seguridad y límites de la sombra

Deshabilitada y autorización denegada por defecto. Activación solo por consumidor backend confiable, dispositivos explícitos, permiso revocable y vencimiento de hasta 24 h. No admite credenciales ni programación enviada por un frontend. No hay ruta HTTP de activación ni nuevo worker.

Registro en RAM: máximo **256 entradas, 1 MiB de contenido serializado, retención de hasta 24 h**. Estados separados: máximo 1.024 canales, con cursor/contadores y hasta 64 UUID por canal. **El límite de 1 MiB no es una cuota del heap total**. La memoria de trabajo del adaptador está limitada a 1.024 canales y 256 segmentos/grupos/coberturas por canal; una saturación invalida evidencia, no convierte una búsqueda parcial en ausencia. Antes del piloto hay que dimensionar estos límites con su inventario concreto.

Al exportar solo aparecen IDs internos, momentos, clasificación, motivos y transiciones hipotéticas. No XML, IP, credenciales, cabeceras, URL de reproducción ni segmentos completos. Los frames se procesan en memoria y no se guardan automáticamente. La autorización se comprueba por observación; ante revocación completa se debe llamar `revoke()` para borrar inmediatamente registros/estados. Reiniciar también elimina el estado: nunca conserva una primera confirmación inventada.

`captureRecordingInterruptionEvidence` ejecuta el algoritmo de búsqueda existente bajo observación. En una integración futura debe **sustituir esa invocación**, jamás ejecutarse además del diagnóstico existente. No es un permiso para buscar de nuevo. Las pruebas comparan sus contadores con el adaptador original. No debe invocarse `service.runRecordings` para una ejecución de sombra aislada, porque esa ruta guarda checks y evalúa incidencias reales.

## Pendientes antes del piloto real

- Interpretar y certificar la programación real por modelo/firmware, incluidos festivos, enlaces, pre/postgrabación y calendario mixto. El contrato UTC del detector está implementado; **el parser de agendas reales no lo está**.
- Certificar semántica de índices y límites de segmentos. El 65 puede devolver extremos recortados al request: un `endTime` igual al fin solicitado no demuestra crecimiento. Sin certificación se deja No verificable.
- Conservar el 08 como no verificable mientras persistan timeouts. Completar validación temporal del 09 antes de autorizar evaluación automática; la referencia puntual de iVMS no certifica todos sus canales.
- Normalizar disparadores en los modelos que los permitan; la captura actual no inventa ni consulta eventos adicionales. Sin esa evidencia, movimiento/eventos no permiten confirmar ausencia.
- Integrar un observador en el punto de consumo existente, sin duplicar búsquedas, trabajos ni escrituras. Probar aislamiento, permisos y rendimiento en Ubuntu/Node 24/PostgreSQL 16 aislado.
- Resolver los nueve controles integrales de procedencia pendientes y repetir validación del futuro paquete protegido. No existe autorización técnica de despliegue por este informe.
- Revisar el futuro almacenamiento de agendas/eventos: el esquema actual no admite directamente `event`/calendarios mixtos. Esta entrega los procesa solo en RAM; **no crea migraciones** ni los fuerza a `continuous`.

El piloto preparado y sus criterios están en [PILOTO.md](PILOTO.md). El resultado de esta etapa es un detector local probado y una sombra reproducible, **no una detección real certificada ni un piloto activo**.

## Reproducir únicamente en desarrollo

Desde `C:\Proyectos\la-plata-it-monitor`:

```powershell
node --test backend/test/recording-interruption.test.js
node deployment/linux/recording-interruption-dev-20261128/replay.mjs
$env:TEST_REPLACEMENT_E2E='0'
npm test
node deployment/linux/recording-interruption-dev-20261128/verify-results.mjs
```

El último comando compara los logs conservados de esta entrega; para una nueva comparación deben regenerarse explícitamente `FULL-SUITE.log` y `DETECTOR.log`. No activar pruebas SQL apuntando a una base operativa.

## Preservación de Windows y reversión

Los 53 inputs del manifiesto de Windows r5 coinciden con sus hashes aprobados. Ejecutable local de producción conservado:

`artifacts/LaPlataITMonitor-visual-20261127-r5.exe`

SHA-256: `619776f532b009a4359c467cd35e4337cd430ceb19f084e2033785f3c8dcf3fc`.

No se inició, recompiló ni actualizó el cliente. No hay cambio operativo que revertir. En laboratorio, `revoke()` deshabilita y limpia la sombra; al finalizar el replay no queda un timer que mantenga Node abierto. Los archivos nuevos pueden retirarse de un candidato futuro sin revertir bases ni tocar incidencias. No se borraron paquetes anteriores ni se realizó push.
