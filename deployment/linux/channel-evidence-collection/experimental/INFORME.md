# Soporte experimental local de ChanStatusList

20/11/2026. **Implementado únicamente en el proyecto local, deshabilitado por defecto. Sin despliegue, SSH ni consultas a los DVR en esta etapa.**

## Resultado y alcance de la evidencia

Con el experimento activado explícitamente en las simulaciones, **seis canales PAL de sucursal 01 (03–08)** se interpretan como señal presente mediante los flags modernos del DS-7108HGHI-M1/V4.83.610. Los **cuatro Lite de sucursal 63 (01–04), DS-7104HGHI-M1/T/V4.83.614, permanecen sin verificar**: sus flags se conservan como observación, pero falta contraste independiente de señal/pérdida en ese firmware.

Esto verifica la interpretación local de evidencia guardada; **no es una nueva comprobación física de esos canales** ni demuestra su estado actual. No se declara que los diez hayan quedado verificados. Los seis PAL son candidatos técnicamente utilizables con este experimento; los cuatro Lite necesitan más evidencia antes de habilitar su clasificación.

Se revisaron los 87 registros anonimizados. Diez contienen muestras suficientes, de cinco DVR y cuatro perfiles; los otros 77 no permiten reconstruir una lista moderna fiable. Las pruebas reconstruyen objetos mínimos a partir de campos permitidos: **no son cuerpos originales capturados**, ya que la recolección los excluyó deliberadamente. La compatibilidad exacta de la envoltura completa en el transporte real sigue siendo una validación previa a cualquier despliegue.

## Implementación

`modernChannels()` mantiene el contrato directo `ChanStatus` existente. Para interpretar la envoltura nueva requiere la opción de código `experimentalChanStatusList: true` y una identidad de modelo/firmware reconocida. El adaptador puede recibir la misma opción, también falsa por defecto. El servicio HTTP/planificador no la proporciona: no hay variable de entorno, botón ni parámetro API para habilitarla.

La normalización acepta únicamente un objeto raíz `ChanStatusList`, con lista `ChanStatus`, IDs numéricos únicos y lista completa según el perfil observado. Los formatos ambiguos, duplicados, incompletos, perfiles desconocidos y campos tipados de forma no validada conservan el rechazo/fallback existente. No se exploran objetos arbitrarios recursivamente ni se generaliza el perfil `other`.

| Perfil experimental | Tratamiento |
| --- | --- |
| DS-7108HGHI-M1 / V4.83.610 | Interpretación de flags numéricos; seis PAL candidatos y dos referencias conocidas concordantes |
| DS-7104HGHI-M1/T / V4.83.600 | Referencias de señal y pérdida concordantes; regresión sin cambios incorrectos |
| DS-7104HGHI-M1/T / V4.83.614 | Estructura reconocida; estados conservados como `unverified`, motivo `profile_requires_signal_validation`; adaptador conserva fallback legacy |
| Resto | No se habilita la envoltura experimental; fallback previo |

El número de canales no se fija globalmente. Las restricciones de cuatro y ocho corresponden exclusivamente a los perfiles experimentales observados; la ruta directa anterior conserva DVR de 4, 8, 16, 32 y otras cantidades admitidas.

## Señal, habilitación y grabación

- `online=1` y `signal=0`, numéricos y en perfil aceptado, confirman señal en la interpretación experimental. No se usa PAL, Lite, habilitación o HTTP 200 como prueba.
- `online=1` y `signal=1` conservan pérdida de video; la polaridad coincide con las referencias conocidas. `online=0, signal=0` indica falta de conexión del canal, separada de pérdida explícita de señal.
- Flags ausentes, tipos desconocidos, conflictos y habilitación inválida conservan `unverified` por canal. Un canal desconocido no invalida la pérdida confirmada de otro.
- `enable=0` no confirma señal. `enable` ausente no se transforma en deshabilitado ni en habilitado.
- `record` se conserva independientemente; `record=0` no implica falla de grabación. No se sustituyen búsquedas de segmentos ni políticas por movimiento.
- Los XML con flags como cadenas no se promueven mediante evidencia JSON numérica. Su aceptación requiere validación propia.

En el perfil Lite aún no validado, la inspección del parser devuelve metadatos y estado desconocido. El adaptador conserva el diagnóstico legacy para no ocultar un eventual `NO VIDEO` ya confirmado. Se probó expresamente este caso con datos simulados.

## Comparación por canal

| Sucursal / modelo / firmware | Canal | Antes | Experimento local | Evidencia pendiente |
| --- | --- | --- | --- | --- |
| 01 / DS-7108HGHI-M1 / V4.83.610 | 03 | Sin verificar, PAL | Con señal | Validación de transporte real antes de despliegue |
| 01 / mismo perfil | 04 | Sin verificar, PAL | Con señal; `record=0` independiente | No inferir grabación |
| 01 / mismo perfil | 05 | Sin verificar, PAL | Con señal | Igual validación de transporte |
| 01 / mismo perfil | 06 | Sin verificar, PAL | Con señal | Igual validación de transporte |
| 01 / mismo perfil | 07 | Sin verificar, PAL | Con señal | Igual validación de transporte |
| 01 / mismo perfil | 08 | Sin verificar, PAL | Con señal; habilitación desconocida | No inventar habilitación |
| 63 / DS-7104HGHI-M1/T / V4.83.614 | 01 | Sin verificar, Lite | Sin verificar | Contraste propio de señal/pérdida del firmware |
| 63 / mismo perfil | 02 | Sin verificar, Lite | Sin verificar | Mismo contraste |
| 63 / mismo perfil | 03 | Sin verificar, Lite | Sin verificar; `record=0` independiente | Mismo contraste; grabación separada |
| 63 / mismo perfil | 04 | Sin verificar, Lite | Sin verificar | Mismo contraste |

La comparación contrafactual sobre la cohorte original de 304 canales es: **214 → 220 con señal, 21 → 21 sin señal, 69 → 63 sin verificar**. No son contadores actuales de producción; se aplican únicamente seis cambios a la instantánea original, sin mezclar recuperaciones naturales posteriores.

`COMPARACION-CANALES.csv` contiene los 304 resultados antes/después. `RESULTADOS.json` incluye las muestras reconstruidas, los seis cambios, los cuatro pendientes y las comparaciones por perfil/canal/instante.

Las muestras de perfiles habilitados producen 20 comparaciones repetidas con estados conocidos y ninguna discrepancia, incluidas dos observaciones de pérdida. El perfil anonimizado `other`, que aportó otras 16 concordancias en la auditoría anterior, queda deliberadamente fuera de la autorización experimental: se conserva su resultado legacy en las simulaciones.

## Solicitudes, caché y simulación aislada

Se simularon dos flotas de **65 DVR**, antes y después, durante **73 ciclos / seis horas virtuales**, con concurrencia máxima dos e interrupciones de comunicación. Cada flota completó 4.745 diagnósticos.

| Medida | Antes | Experimento |
| --- | ---: | ---: |
| Operaciones lógicas simuladas | 10.185 | 10.107 |
| Concurrencia máxima | 2 | 2 |
| Tráfico real a DVR | 0 | 0 |
| Escrituras PostgreSQL | 0 | 0 |

La reducción es de 78 operaciones en esta mezcla sintética, al evitar algunos fallbacks. No se presenta como ahorro real medido en Ubuntu. No se introdujeron rutas, reintentos, cambios de intervalos ni resultados de señal en caché: se conserva únicamente el mecanismo previo de identidad/compatibilidad. Los estados se obtienen de respuestas del ciclo simulado actual; los metadatos de caché no cuentan como éxitos nuevos.

## Incidencias, historial y seguridad

No se modificó `incidents/evaluate.js`, la persistencia, el esquema PostgreSQL ni el historial. El experimento solo entrega observaciones al contrato existente. Los resultados Lite desconocidos no producen recuperación; la pérdida y la señal admitidas conservan sus respectivas evidencias. La suite existente valida apertura tras dos fallas y recuperación tras dos lecturas satisfactorias, sin cambios de reglas.

Se conservaron las 21 pérdidas de la cohorte original en la regresión legacy y en la comparación contrafactual. No se tocaron incidencias reales ni se actualizaron registros históricos. Tampoco se modificaron credenciales, `.env`, destinos autorizados, transporte protegido, HDD, reloj o grabaciones.

## Pruebas y reproducibilidad

- 15 pruebas específicas: habilitación explícita, perfiles/firmware, PAL, Lite sin validar, señales conocidas, errores por canal, deshabilitación, tipos, listas incompletas/ambiguas, XML no validado, fallback, separación de grabación, contrato directo y flotas simuladas.
- Suite backend final: **468 aprobadas, 0 fallos, 37 omisiones condicionales** (505 pruebas incluyendo subpruebas). Suite de escritorio: **190 aprobadas, 0 fallos, 4 omisiones condicionales**. Las 15 específicas están incluidas en el total backend, no se suman de nuevo.
- Regresiones de backend y escritorio: resultados en `../experimental-backend.log` y `../experimental-desktop.log`. La suite backend se ejecutó finalmente en serie, sin modificar límites del recolector.
- Una ejecución paralela encontró `analysis_limited` donde una prueba anterior esperaba `unrecognized_schema`: se alcanzó el presupuesto de 5 ms del recolector bajo competencia de CPU. El control se mantuvo intacto y se conservó el log en `../experimental-backend-parallel.log`; no se amplió el presupuesto ni se relajó la prueba.
- No se ejecutaron pruebas PostgreSQL operativas ni una validación nativa en Ubuntu en esta etapa local. Las omisiones condicionales se reportan en los logs; no se presentan como aprobadas.

```powershell
node --test backend/test/chan-status-list-experimental.test.js
node deployment/linux/channel-evidence-collection/experimental/replay.mjs
node --test --test-concurrency=1 backend/test/*.test.js
npm --prefix desktop test
```

## Archivos y próximos pasos

Código local modificado: `backend/src/adapters/recorders/hikvision/parse.js`, `index.js`. Prueba nueva: `backend/test/chan-status-list-experimental.test.js`. Se agregaron este informe, el replay offline y sus resultados; no se creó migración ni paquete de despliegue.

Para continuar: validar la envoltura completa del transporte en un ensayo autorizado y contrastar el perfil Lite con un canal de señal/pérdida conocida sin modificar el DVR. Después, revisar seguridad, persistencia y recuperación en PostgreSQL aislado antes de proponer despliegue. **Producción permanece sin cambios y la opción experimental sigue deshabilitada en la aplicación.**
