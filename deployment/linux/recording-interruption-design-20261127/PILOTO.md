# Propuesta de piloto — sin ejecución autorizada en esta etapa

## Fase A: laboratorio y compatibilidad

Desarrollar la función solo después de aprobar el diseño. Usar DVR simulados y PostgreSQL aislado; cubrir [PRUEBAS.md](PRUEBAS.md). Mantener la nueva interpretación deshabilitada por defecto y probar actualización y reversión sin tocar producción. No cambiar los intervalos actuales.

Para obtener programación real, será necesaria **otra autorización**: inicialmente 08, 09 y 65, GET profile y GET tracks, hasta una capabilities de un track ya descubierto si hace falta, máximo **nueve consultas lógicas/18 intercambios Digest** entre los tres. Sin sondeo de IDs, paginación o variantes adicionales. Este presupuesto es una propuesta; **no está aprobado ni se ejecutó**. Las rutas deben incorporarse de forma limitada y revisada al transporte seguro antes de cualquier uso; no se fuerza la allowlist existente.

La evidencia actual solo confirma búsquedas de segmentos y perfiles puntuales, no programación ni semántica completa de los segmentos. Capturar únicamente campos permitidos, nunca fuentes/credenciales/URLs contenidas en el XML. No modificar ninguna configuración del DVR.

## Fase B: sombra de 08, 09 y 65

Al menos **48 horas completas** propuestas, después de validaciones y autorización separada de entrega/ejecución:

| DVR | Papel | Condición |
|---|---|---|
| 65 | Control positivo de búsqueda/perfil, en sus ciclos actuales de una hora | Confirmar programación real y semántica de fechas/segmentos antes de inferir interrupción/recuperación. No asumir grabación continua por el positivo previo. |
| 08 | Control de fallos de consulta | Conservar una hora y No verificable ante timeout. Medir fases en las comprobaciones existentes solo si se autoriza instrumentación; no aumentar límites o intentos por defecto. |
| 09 | Validación temporal y de programación | Preparar perfil dvr_local del monitor con referencia de iVMS y comprobar el mapeo; no corregir el DVR. Sigue sin automatismo hasta que se apruebe expresamente su nueva activación a una hora. |

Si 09 no queda habilitado por otra autorización, usarlo solo como fixture de datos guardados: no simular que fue monitoreado automáticamente. Los ciclos de 08/65 conservan su frecuencia. Cualquier trabajo nuevo de 09 o lectura periódica de programación debe figurar en el presupuesto aprobado, sin duplicar el scheduler.

En sombra se calculan decisiones **sin crear, cerrar ni modificar incidencias reales**. No escribir resultados de sombra como checks operativos ni permitir que el evaluador actual los consuma; usar un canal de evidencia aislado, acotado, con retención y acceso aprobados. No generar fallas desconectando cámaras, apagando DVR o cambiando agendas. La inyección de fallos se hace únicamente en simuladores.

## Fase C: habilitación limitada de alertas

Solo tras revisar la sombra y recibir otra autorización: habilitar los tipos de evidencia realmente certificados en los DVR/canales aprobados, máximo tres equipos. Puede ocurrir que continua quede validada y movimiento/eventos permanezcan No verificable para incumplimiento; no ampliar artificialmente la compatibilidad para completar el piloto.

Reutilizar las incidencias existentes. La segunda confirmación debe llegar en el siguiente ciclo normal; no se añaden reintentos rápidos. Registrar apertura/recuperación con evidencias de checks distintas y programación estable. Avisar claramente que el tiempo de detección depende del intervalo horario, umbral de ausencia, maduración y disponibilidad de evidencia.

## Criterios de aceptación propuestos

- Cero falsas aperturas, recuperaciones o duplicados; cero escrituras al DVR; historial e incidencias previas conservados. Un desconocido no se interpreta como éxito ni falla.
- Programación, perfiles y track/canal verificables por firmware. Validación de la semántica de los límites de segmento, no solo HTTP200 o coincidencia de endTime con la ventana solicitada.
- Para declarar un modelo apto: ≥95% de sus ciclos con clasificación útil/compatible y cobertura trazable durante la ventana completa; no confundir búsqueda parcial con fallo del trabajo. Si 08 sigue en timeout, su familia no queda validada por el control 65.
- Publicar dos métricas distintas: proporción de ciclos con búsqueda/política/tiempo técnicamente válidos, y proporción de ventanas de incumplimiento que realmente pueden evaluarse. Movimiento sin actividad puede ser un resultado informativo válido, pero no certifica capacidad de detectar una interrupción en ese canal. No esconder los No verificables dentro del 95% ni exigir actividad artificial para mejorar la tasa.
- Reloj/general: cola p95 ≤5 s, p99 ≤15 s y sin degradación >20% frente a una ventana comparable; pausas de mantenimiento identificadas aparte. Rechazar máximos inexplicados >120 s aunque el p95 global sea bajo.
- Grabaciones: cola p95 ≤30 s y máximo ≤120 s; ningún trabajo fuera de su presupuesto, duplicado, abandonado o con cola que crezca entre ciclos.
- Recursos nativos: CPU p95 de un minuto <70% de las 2 vCPU asignadas, disponible >1 GiB, sin swap creciente; conexiones dentro de los límites vigentes, sin rechazos ni aumento de max_connections. Son umbrales propuestos, no resultados medidos aquí.
- Carril de grabaciones ≤25% como presupuesto inicial para el lote y métricas de solicitudes/retención dentro de los límites autorizados. No es una cuota vigente ni se aplica por este documento.

## Rechazo y reversión

Ante fallo crítico, desactivar únicamente la interpretación/piloto nuevo y conservar el monitor en estado seguro. Restaurar código/configuración del monitor aprobados, incluidos los valores anteriores de 09 si se hubiera autorizado su alta; no modificar agendas de 08/65, otros DVR o intervalos generales.

Preservar cualquier esquema aditivo y evidencia/historial si existieran en una futura entrega. La reversión de código no borra ni cierra incidencias para mejorar métricas. En sombra no hay incidencias nuevas que limpiar; antes de producción debe demostrarse que el backend anterior puede leer los datos nuevos o documentar el bloqueo.

## Ampliación a los 63

Después de la aceptación, proponer lotes de **hasta cinco DVR**, priorizando firmware ya validado, política conocida y enlace estable. Revisar al menos 48 h completas por lote antes de otra autorización. El parecido del modelo no reemplaza la validación por firmware ni autoriza una sucursal nueva.

Para cada alta: comprobar destino/canal seguro, credenciales, agenda real, perfil horario, cobertura por canal, presupuesto y configuración anterior. Los equipos sin monitor de grabaciones no están comprobados por el valor default; necesitan un alta explícita con intervalo aprobado, inicialmente una hora como propuesta. No se habilitan los 63 de forma automática ni se cambia la programación interna de ningún DVR.

Si no hay evidencia de disparadores o índices completos en un modelo, documentar la limitación y mantener No verificable. Mejor cobertura significa más evidencia fiable, no convertir desconocidos en normales ni inventar fallas por falta de movimiento.
