# Diseño: alertas por interrupción de grabaciones

## Objetivo y alcance

Detectar **«Grabación interrumpida»** cuando existe una obligación real de grabar y evidencia suficiente de incumplimiento; recuperar automáticamente cuando hay evidencia nueva de reanudación. **No se propone monitoreo de un minuto ni cambiar los intervalos actuales.**

Este documento es diseño, no implementación del monitor. No hubo SSH, SQL, consultas a DVR, cambios de Windows, despliegues ni alteración de incidencias. El permiso anterior de ocho consultas fue consumido: no se reutiliza. El modelo de aceptación adjunto es sintético y no está importado por el producto.

## Punto de partida comprobado

| Caso | Evidencia existente | Uso en el diseño |
|---|---|---|
| 08 | DS-7108HGHI-K1 V4.30.204; búsqueda puntual conectó TCP en 4,289 ms y venció a 4034 ms esperando cabeceras. | Control de estados No verificable; un timeout no demuestra interrupción de grabación ni error HDD. Falta causa última de la demora. |
| 09 | DS-7104HGHI-F1 V4.30.101; perfil local devolvió un segmento que abarca las 17:23 indicadas en iVMS; UTC no encontró coincidencias. | El perfil temporal es condición previa de evaluación. No modificar el reloj del DVR ni aplicar todavía el perfil al monitor. Solo se validó puntualmente canal 01. |
| 65 | DS-7104HGHI-M1/T V4.83.600, build 241230; canal 01 respondió correctamente y cuatro canales tenían resultados automáticos válidos en el corte anterior. | Control positivo de segmentos. No acredita continuidad íntegra, todos los modos de grabación ni lectura de programación. |

Referencia: [validación puntual](../recording-targeted-validation-20261127/INFORME.md), 27/11/2026 17:29:47–17:30:06 Paraguay. La captura de cobertura de 10:43 del mismo día tenía **63 DVR y 304 canales**; 08/65 son los únicos dos con comprobaciones automáticas de grabación habilitadas, a **60 minutos**. El resto no se considera monitoreado por el valor predeterminado de una hora.

## Lo existente y lo que falta

El backend ya tiene comprobaciones automáticas de grabaciones separadas, historial, cursor idempotente, reglas por canal, doble confirmación y recuperación. `recordingHealth` puede producir gap_confirmed bajo política continua y cobertura suficiente; el evaluador traduce esa evidencia a problem_type=recording. Las ausencias por movimiento o política desconocida no abren incidencias.

Falta obtener e interpretar de forma fiable la programación real y sus excepciones. El esquema y los validadores actuales admiten únicamente **motion, continuous, unknown**: no hay modo event independiente ni calendario mixto por franja. Tampoco se verifica toda la unión de segmentos para localizar huecos internos. No basta con cambiar el título de una alerta o tratar todo equipo como continuo.

## 1. Flujo de verificación propuesto

En el trabajo de grabaciones existente, conservando agenda, exclusión por DVR, un carril de grabaciones y dos cupos compartidos:

1. **Validar seguridad y destino:** identidad registrada, autorización vigente, canal protegido, credenciales, guardián y permisos. Una revocación o error no se sortea con caché o rutas alternativas no aprobadas.
2. **Leer programación compatible:** vincular track real con canal registrado, habilitación, modo, franjas, excepciones y pre/postgrabación. No deducir IDs de programación solo a partir de canal×100+1. Conservar procedencia, versión y huella.
3. **Validar tiempo:** referencia Paraguay, reloj del DVR, perfil de timestamps de búsqueda/respuesta por equipo y tolerancia existente. No normalizar una zona/fecha ambigua por suposición. Un perfil distinto invalida la racha anterior.
4. **Calcular obligación:** intersectar la programación aplicable con una ventana de comprobación ya madura. Excluir tramos futuros y el margen aprobado para finalizar/indexar segmentos. Dividir medianoche y aplicar festivos/excepciones antes de evaluar.
5. **Buscar segmentos:** usar filtros y track correctos, recorrer solo la cobertura presupuestada. Registrar exactamente qué intervalo quedó completo y cuál no. No exigir recorrer todas las 24 h para evaluar un tramo reciente si ese tramo está completamente comprobado.
6. **Clasificar evidencia por canal:** resultado positivo, ausencia confirmable o No verificable. Separar existencia de un segmento, actualidad y cobertura del tramo; no usar HTTP200, señal o HDD como sustituto.
7. **Confirmar y almacenar**, solo en una implementación futura autorizada: alimentar el evaluador existente con dos observaciones válidas independientes; no crear un segundo programador ni un segundo motor de incidencias.

```mermaid
flowchart TD
  A[Seguridad, programación y hora válidas] --> B[Obligación de grabar demostrada]
  B --> C[Búsqueda fresca con cobertura suficiente]
  C --> D{Evidencia por canal}
  D -->|Ausencia exigible en dos lecturas| E[Grabación interrumpida]
  D -->|Datos insuficientes| F[No verificable]
  E -->|Dos lecturas con reanudación posterior y avance válido| G[Recuperada, conservar historial]
  E -->|Timeout, silencio o clip antiguo| H[Abierta, verificación pendiente]
```

### Contrato de evidencia propuesto

Por canal: device_id, channel_id y track mapeado; IDs de trabajo/check, fuente automática, consulta real ejecutada, tiempos programado/inicio/fin; target_signature, schedule_hash, versión de perfil horario; franjas esperadas; ventana solicitada/madura, cobertura de búsqueda, paginación y errores; segmentos normalizados y huellas opacas cuando existan; disparadores correlacionados; última evidencia válida y motivo de desconocimiento.

No guardar secretos, cuerpos XML completos, URL de reproducción ni video. Si la programación contiene fuentes/credenciales, extraer solo campos permitidos en RAM. Un hash opaco de identificador puede servir para deduplicar, nunca para inferir que existe una grabación.

## 2. Decisiones según modo

| Modo real verificado | Evidencia positiva | Evidencia de interrupción | Cuándo queda No verificable |
|---|---|---|---|
| **Continua** | Segmentos posteriores a la falla que cubren el tramo reciente esperado y avanzan en el tiempo. | Hueco vigente en la cola del período esperado, mayor que el umbral aprobado, con búsqueda completa en ese tramo y horario/política válidos. | Consulta incompleta, timestamp ambiguo, calendario desconocido o semántica de límites no fiable. |
| **Movimiento** | Segmento nuevo del canal; si se dispone del disparador, coincidencia con su ventana y enlace. | Movimiento real, fechado y vinculado al canal de grabación, que debió producir un segmento, más búsqueda completa sin el registro esperado. | No se sabe si hubo movimiento, no hay enlace verificable o el modelo no expone esa evidencia. Ausencia sola no es falla. |
| **Eventos/alarma** | Segmento nuevo coherente con el evento y los tiempos de pre/postgrabación. | Evento compatible, conocido y vinculado, dentro de horario, cuyo segmento esperado falta en búsquedas completas independientes. | Evento o enlace desconocido, historial de alarmas incompleto o reloj no fiable. No suponer que iVMS y logSearch contienen todos los mismos eventos. |
| **Mixta por franja** | Aplicar el modo correspondiente a cada intervalo. | Solo en el intervalo con obligación verificada; nunca aplicar continua a la jornada completa por un tramo continuo. | Franjas superpuestas sin precedencia documentada, referencias o excepciones sin resolver. |
| **Deshabilitada/fuera de horario** | No corresponde exigir grabación. | No abre una interrupción por ausencia. | Puede mostrarse **No programado**, distinto de cámara libre; una incidencia anterior no se recupera solo por deshabilitar la agenda. |
| **Desconocida** | Puede informarse que se encontró un segmento, sin afirmar política o continuidad. | No se abre una interrupción por ausencia. | Política insuficiente: mantener No verificable para incumplimiento de programación. |

Un error explícito de grabación/evento del DVR puede ser evidencia adicional si el modelo permite verificarlo; un error HDD no demuestra automáticamente que todos los canales dejaron de grabar. Se conservan las alertas HDD y señal independientes. El modo motion/event por sí solo no indica actividad ni grabación esperada en ese momento.

### Existencia, continuidad y límites de archivos

Un segmento que intersecta una ventana acredita una coincidencia en el índice ISAPI. No demuestra reproducción íntegra ni que toda la ventana esté cubierta. Algunos resultados pueden recortarse a los límites solicitados, como se advirtió en la validación puntual: **no confundir un endTime igual al final de búsqueda con prueba independiente de que el archivo está creciendo**.

Antes de usar avance como recuperación, el perfil del modelo debe garantizar la semántica de fechas/segmentos o aportar otra evidencia fiable. Si no se puede distinguir recorte de crecimiento real con lecturas compatibles, la recuperación automática de esa evidencia queda bloqueada; no se resuelve por una fecha reflejada del request. No se descargarán videos para sortear esa limitación sin otra autorización.

## 3. Apertura de «Grabación interrumpida»

Reutilizar **problem_type=recording**, clave lógica DVR+canal+tipo y los eventos/historial existentes. El título nuevo se aplica a incidencias nuevas; no reescribir títulos o registros históricos en una actualización masiva.

Primera observación elegible: **Sospecha, 1/2**. Segunda observación elegible consecutiva: **Falla confirmada**, abre o actualiza una única incidencia. Se requieren:

- Dos checks diferentes, recientes, terminados y automáticos; cada uno realizó una lectura real. Duplicados, consultas omitidas, caché, manuales o checks fuera de orden no cuentan como segunda confirmación.
- Mismo destino, canal, perfil temporal y programación vigente. Obtener/validar la programación antes de usar una ausencia para alertar; un cambio interrumpe la racha y conserva la incidencia anterior si existe.
- Cobertura suficiente del **tramo actualmente exigible**, no solo un hueco antiguo que ya terminó. Un error o No verificable corta las rachas y deja la incidencia existente abierta con verificación pendiente.
- Para movimiento/eventos: disparador real y enlace de grabación confiables, más madurez de su ventana. Dos búsquedas del mismo disparador pueden confirmar la ausencia del mismo hecho; no requieren dos fallos distintos, pero sí dos lecturas independientes válidas.

Fechas separadas: último segmento probado; comienzo estimado del hueco (o cota si solo se conoce una ventana vacía); primera detección del monitor; confirmación/apertura. No inventar un momento exacto de corte de grabación cuando el índice solo permite acotarlo.

En un DVR con varios canales afectados, agrupar la presentación y notificación por equipo/sucursal. No duplicar otra incidencia global idéntica si las incidencias por canal ya representan el problema. Una causa HDD común solo se vincula cuando esté demostrada; no se deduce del hecho de compartir DVR.

## 4. Recuperación automática

Primera observación de reanudación: **Recuperación pendiente, 1/2**. Segunda consecutiva válida: cerrar la misma incidencia y conservar eventos, fechas y segmentos que acreditan la recuperación.

Requiere segmentos **posteriores al período de falla**, con avance verificable de evidencia y cumplimiento del tramo esperado actual. Dos llamadas que devuelven el mismo clip viejo no son dos reanudaciones. El check debe ser nuevo y su evidencia no reutilizada, con programación/perfil vigentes. HDD normal, vuelta de señal, ausencia de alarmas, cambio de programación o horario sin demanda no son evidencia de recuperación.

Si la cámara vuelve a grabar pero persiste un hueco histórico, la incidencia activa puede recuperarse tras las dos pruebas de reanudación y el hueco queda en historial. No exigir rellenar el pasado para cerrar una falla actual. La auditoría de huecos históricos se muestra separada; no reabre continuamente una interrupción ya recuperada por volver a buscar las mismas 24 horas.

En movimiento/eventos, si no hay nueva actividad que permita acreditar grabación posterior, la recuperación puede permanecer pendiente sin plazo garantizado. Un segmento nuevo puede acreditar reanudación; cuando se evalúe un evento esperado, hay que comprobar su canal y ventana. No fabricar éxitos porque no hubo movimiento.

## 5. Intervalos y tiempo de aviso

**08 y 65 continúan a 60 minutos**; 09 permanece sin automatismo de grabaciones hasta autorización separada. No se cambian general, reloj, señal, HDD, TCP/ICMP ni actualización visual. La incorporación posterior de DVR sin tarea es una activación nueva que requiere intervalo explícito aprobado; no se trata el default como configuración existente.

Con intervalo I, umbral de ausencia G y margen de maduración δ, dos confirmaciones normales pueden abrir una incidencia aproximadamente entre **G+δ+I y G+δ+2I**, más retrasos de cola/consulta. Ejemplo ilustrativo con I=60 min, G=60 min y δ=2 min: **122–182 minutos** desde el cese, no uno o dos minutos. El margen de dos minutos no se aplica aquí y deberá validarse por modelo. Una recuperación continua con dos ciclos puede tardar aproximadamente **60–120 min**, más maduración y cola; en modos condicionados depende también de la actividad.

La verificación debe ser fiable con los intervalos actuales. Si ese tiempo no satisface una necesidad operativa futura, habrá que autorizar otro diseño de confirmación o evidencia por eventos; no se introduce un reintento rápido en esta etapa.

## 6. Caché, carga y dimensionamiento

Reutilizar la optimización ISAPI de identidad/compatibilidad. La programación normalizada puede tener caché para presentación; antes de confirmar ausencia o recuperación debe acreditarse su vigencia. Cachear capacidades nunca equivale a cachear lecturas de segmentos, señal, HDD o reloj para confirmar estados. Revocación/destino siempre se validan antes de consultar.

La simulación existente de ampliación horaria muestra margen en condiciones rápidas, pero estrés con 63 búsquedas y trabajos generales lentos dejó 55 pendientes y retrasó relojes hasta 383 s. No es una medición nativa nueva ni certifica capacidad en producción. Mantener un carril de grabaciones, dos cupos globales, exclusión por DVR, fases escalonadas y corte por presupuesto; no aumentar concurrencia para ocultar demoras.

Para los 304 canales del corte, el límite actual orientativo de búsquedas+hora es **367–1279 consultas lógicas/h** si se procesan todos los DVR a una hora. Una lectura adicional de programación por DVR/ciclo añadiría hasta **63/h**, dando **430–1342/h**, o **860–2684 intercambios HTTP/h** con un desafío Digest por consulta. No incluye descubrimiento inicial, consultas de capacidades ni correlación de eventos: deben presupuestarse explícitamente según compatibilidad. Son cálculos, no tráfico medido.

No dividir cada canal en un trabajo nuevo si el trabajo existente del DVR puede gestionar su presupuesto. Un resultado truncado se registra como parcial; jamás como ventana sin grabación. Si un presupuesto bajo impide evaluar todos los canales, rotar cobertura con trazabilidad puede ser una opción futura, pero no afirmar que todos se comprueban en cada ciclo. Requiere otra decisión y pruebas; no se aplica ahora.

## 7. Datos y compatibilidad de una futura implementación

Reutilizar checks/details, incident_rules_state, incident_recording_cursor e incident_events. Haría falta representar programación normalizada y evidencia de obligación/avance, con versión y huella. **No se creó ni ejecutó una migración.**

Para un ensayo en sombra, usar exclusivamente datos sintéticos o RAM/artefactos de laboratorio. Antes de producción debe decidirse si el calendario se conserva en JSONB versionado del esquema existente o en una estructura específica. Si el modo event/mixed se añade a columnas tipadas actuales, sus CHECK y validadores requieren una migración aditiva revisada; no forzarlos como continuous ni falsear unknown. Debe probarse compatibilidad/rollback del backend anterior antes de aprobar cualquier cambio de esquema.

Cambios futuros previstos, no realizados: adaptador/normalizador de programación; recording-health y overview para evidencias por franja; servicio de grabaciones para vigencia y presupuesto; evaluador para confirmación/avance sin duplicados; representación de modo/política y pruebas de integración. Windows solo necesitaría mostrar estados adicionales una vez aprobado el contrato; no se cambia en este trabajo.

## 8. Pruebas y piloto

[PRUEBAS.md](PRUEBAS.md) define la matriz obligatoria; [PILOTO.md](PILOTO.md) propone 08, 09 y 65, primero en sombra. El modelo conceptual `acceptance-model.test.mjs` ejecuta 17 casos aislados: doble confirmación, deduplicación, falta de actividad, errores, cambio de política, recuperación con avance e independencia de señal/HDD. **No valida XML de programación real, firmware, permisos Linux o rendimiento nativo.**

Ningún DVR está todavía certificado para lectura de su programación mediante los datos guardados. Las rutas candidatas y sus límites documentales están en [la investigación de cobertura](../recording-coverage-study-20261127/SOURCES.md). Leerlas necesitará autorización nueva y una extensión revisada del transporte protegido: el permiso anterior de ocho consultas no incluía esas rutas y está agotado.

La siguiente decisión es aprobar el diseño y el alcance de un laboratorio aislado; después, autorizar expresamente cualquier consulta de programación/piloto y despliegue. No se propone activar los 63 ni cambiar su programación interna.
