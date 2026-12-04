# Piloto propuesto — pendiente de autorización

No ejecutado ni programado. No se cambiaron servicios, políticas, intervalos ni DVR.

## A. Resolver incertidumbres sin ampliar cobertura

Conservar 08 y 65 cada 60 minutos. 65 es control; 08 conserva No verificable ante timeout. En una futura entrega aprobada, añadir exclusivamente tiempos de conexión, desafío Digest, petición autenticada, primeras cabeceras y fin a sus comprobaciones existentes. No generar reintentos nuevos. Mantener límites de 4 segundos/intercambio y 45 segundos/trabajo mientras se mide; no incrementarlos por suposición.

Métricas sin secretos, IP, URLs de reproducción o XML: tipo de ruta fijo, duración y categoría. Máximo propuesto: RAM 256 entradas/1 MiB/24 h; exportación saneada antes de caducar, desactivación automática. No confundir cada desafío 401 con un fallo de autenticación. Un 401/403 final detiene el ensayo de ese equipo; no repetir credenciales.

## B. Descubrimiento de programación: 08, 09 y 65 solamente

Requiere autorización posterior expresa para nuevas lecturas ISAPI y una entrega del transporte protegido que acepte únicamente GET de las rutas fijas aprobadas. El transporte actual no permite estas rutas.

Presupuesto inicial por DVR: GET `/ISAPI/ContentMgmt/record/profile` y GET `/ISAPI/ContentMgmt/record/tracks`; hasta una lectura de capabilities de un track descubierto solo si hace falta, máximo tres consultas lógicas. Sin inventar IDs ni sondear rangos. Si no alcanza para comprender el modelo, parar como compatibilidad pendiente y documentar la ampliación necesaria. No fallback ilimitado ni GET por cada canal en el ciclo normal.

El XML de tracks podría contener fuentes o accesos: no guardar el cuerpo. Conservar únicamente ID del track/canal mapeado, habilitación, modo, día/franjas, pre/postgrabación y huella de la programación. Límites de respuesta actuales, XXE rechazado y ninguna URL externa seguida. Si aparece contenido truncado o referencias de horario sin resolver, dejar política desconocida. No habilitar PUT, DELETE ni comandos de inicio/parada.

La lectura inicial consume como máximo nueve consultas lógicas entre los tres DVR, hasta 18 solicitudes HTTP si cada una requiere desafío Digest. No repetirla en cada ciclo. Las capacidades podrían cachearse seis horas y la programación una hora para presentación, invalidando por modelo, firmware, destino o cambio detectado. Antes de usar una ausencia como evidencia de fallo se necesita una lectura de programación vigente, presupuestada y limitada; si no se puede obtener, queda No verificable. El costo de esas lecturas de confirmación debe medirse y añadirse al presupuesto, no ocultarse dentro de la estimación de búsquedas de segmentos.

Para 09, obtener además una referencia independiente de un segmento en iVMS con hora local conocida y contrastarla con el perfil del protocolo. No aplicar automáticamente el perfil de 08/65 ni sumar tres horas a registros históricos. La referencia visual no exige escribir ni modificar el DVR. Mantener 09 sin tarea automática hasta validar horario, permisos y programación.

## C. Sombra antes de alertas nuevas

Durante 24–48 h completas, comparar programación normalizada y segmentos en paralelo, sin cambiar el evaluador de incidencias. No usar únicamente la presencia de un segmento final para afirmar continuidad del resto del intervalo. Reconocer franjas sin grabación prevista, cruces de medianoche, días festivos/excepciones y modos mixtos. Una referencia no resuelta o un cambio de firmware/programación invalida la política para futuras confirmaciones, no resuelve incidencias existentes.

## D. Incorporación limitada

Solo si A–C aprueban, solicitar una activación separada de 09 a 60 minutos, conservando sus valores anteriores. Máximo tres DVR automáticos (08/65/09); ningún otro alta automática. Escalonar vencimientos, una búsqueda de grabaciones y dos trabajos globales como máximo; exclusión por DVR. No cambiar relojes, general, TCP/ICMP ni grabaciones existentes de los otros dos equipos. Si 08 continúa sin poder verificarse, no declarar resuelto su problema ni ampliar globalmente.

## Criterios para continuar

- Guía y respuesta de programación interpretables por modelo/firmware; mapeo de canales y perfil horario verificados. Sin contradicciones con la referencia independiente.
- Ventana completa de al menos 24 h; ≥95% de comprobaciones del piloto con resultado interpretable, no meramente HTTP 200. 08 debe demostrar mejora antes de declararse apto para extensión de su familia.
- Cero falsas pérdidas, falsas grabaciones normales, cierres indebidos, duplicados o escrituras al DVR. Movimiento/eventos sin actividad permanecen informativos o desconocidos.
- Retraso respecto del vencimiento: p95 ≤5 s y p99 ≤15 s para reloj/general, sin empeorar >20% frente a una ventana comparable; pausas programadas se identifican separadamente. Máximo sin justificar >120 s es rechazo aunque p95 sea bajo.
- Grabaciones: p95 de cola ≤30 s, máximo ≤120 s, ningún trabajo en curso fuera de su plazo, ni leases abandonados. Tiempo de servicio se mide separado de cola.
- Ninguna acumulación sostenida entre ciclos. Carril de grabaciones ≤25% como presupuesto inicial; no es un límite actualmente impuesto por el sistema.
- CPU p95 de 1 minuto <70% de las 2 vCPU asignadas, memoria disponible >1 GiB, sin swap creciente; conexiones PostgreSQL dentro del límite actual del monitor, sin rechazos ni incremento de max_connections. Se necesitan mediciones nativas: esta investigación no certifica esos umbrales.

Los umbrales son una propuesta para autorización, no cambios aplicados ni garantías de cumplimiento actual.

## Rechazo y reversión

Ante problema crítico de seguridad, detener únicamente la función experimental mediante los controles existentes y conservar el estado seguro. Ante regresión funcional o de recursos, retirar el recolector/lectura experimental y volver al release respaldado según el actualizador protegido; mantener esquema aditivo e historial, sin borrar incidencias. Si se hubiera autorizado 09, devolver solo su configuración de monitoreo al estado anterior documentado; no modificar 08/65 ni otros DVR.

No introducir incidencias nuevas durante la sombra evita una limpieza artificial posterior. Un piloto futuro con incidencias habilitadas conserva la evidencia y sus reglas de recuperación; no se cierran manualmente para mejorar las métricas. Exportar y verificar los resultados antes de terminar. Extensión posterior por lotes de hasta cinco, con revisión de una ventana completa por lote, requiere una nueva decisión.
