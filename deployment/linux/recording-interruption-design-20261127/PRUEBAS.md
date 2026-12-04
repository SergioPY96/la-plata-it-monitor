# Pruebas necesarias antes de implementar y desplegar

El modelo conceptual adjunto aprobó **17 casos**, sin red ni SQL. Es una demostración de reglas con entradas normalizadas, no la implementación de un parser real o validación del servicio. Las pruebas siguientes son requisitos de una futura entrega; no se declaran ejecutadas aquí.

## Matriz funcional obligatoria

| Grupo | Casos mínimos | Resultado exigido |
|---|---|---|
| Lectura de programación | Respuestas de cada modelo/firmware; campos opcionales; namespaces; referencias; duplicados; canal/track sin correspondencia | Una política trazable o desconocida. HTTP200 no basta; no asumir un canal principal por substream. |
| Seguridad del XML | XXE/DOCTYPE, tamaños excedidos, valores no reconocidos, campos con credenciales/RTSP, respuestas parciales | Rechazo seguro y exportación permitida por campos; no guardar cuerpos o secretos. |
| Calendarios | Semana completa, varias franjas, continua/movimiento/eventos, solapamientos, prioridades, festivos/excepciones, deshabilitado | Obligación solo donde el calendario real la establece. Si una precedencia o excepción no puede resolverse, no confirmar ausencia. |
| Hora | UTC real, local con offset, Z que representa hora local como 09, perfiles de 08/65, fecha inválida, reloj >120 s, medianoche, discontinuidades | Horario comprobado por equipo o No verificable. No aplicar automáticamente otro perfil ni modificar el reloj. |
| Cobertura | NO MATCHES completo, segmentos ordenados/no ordenados/solapados, hueco al final e interno, maxResults/MORE, paginación trabada, límite de consultas | Diferenciar ausencia probada de cobertura insuficiente; un segmento final no acredita el intervalo anterior. |
| Límites de archivos | Intervalos completos y recortados por el DVR al request; mismo identificador con/sin avance; archivo nuevo | No contar un reflejo del extremo solicitado como nueva evidencia de grabación. Validar semántica por firmware antes de recuperación automática. |
| Continua | Parada real en simulador, margen de cierre/índice, umbral de ausencia, reanudación | Dos fallos frescos abren una incidencia; dos pruebas nuevas de grabación posterior la recuperan. |
| Movimiento/eventos | Ausencia de actividad, actividad sin enlace, enlace deshabilitado, disparador fuera de horario, evento perdido, pre/postgrabación, segmento esperado presente/ausente | No alertar por silencio; solo evaluar incumplimiento con obligación/disparador demostrado. |
| Observaciones | Fuente manual/automática, omitida por cooldown, caché, fallo de conexión, timeout, autenticación, resultados antiguos/incompletos | No contar como nueva confirmación ni resolver una incidencia sin evidencia. |
| Independencia | Señal presente sin grabación; señal perdida con segmentos anteriores/nuevos; HDD normal, error y recuperación | Conservar estados por separado; no inventar causalidad ni usar HDD normal como éxito de grabación. |
| Confirmación | Un fallo, dos consecutivos, desconocido entre fallos, resultados fuera de orden y repetidos, cambio de destino/política | Rachas correctas e idempotencia. El desconocido rompe rachas y preserva el incidente abierto. |
| Recuperación | Clip viejo repetido en checks nuevos; dos clips posteriores; clip que avanza pero sigue anterior al hueco; desconocido entre éxitos | Solo se cierra con reanudación posterior y evidencia independiente; historial intacto. |
| Historial | Hueco antiguo con cola actual cubierta; programación deshabilitada después de una falla; reemplazo con nuevo device_id | No reabrir el mismo hueco como falla actual, no recuperar por deshabilitar agenda ni cerrar la falla del equipo anterior con datos del reemplazo. |

## PostgreSQL e integración, en aislamiento

- Reusar el laboratorio nativo Ubuntu/Node/PostgreSQL 16 previamente utilizado si sigue disponible, verificándolo primero; si no existe, no sustituirlo por escrituras de prueba en producción.
- Cargar inventario representativo sintético, credenciales ficticias cifradas, incidencias existentes y calendarios mixtos.
- Dos workers reclamando/evaluando el mismo check: una evaluación, una incidencia por DVR/canal/tipo, sin notificación duplicada.
- Interrumpir antes/después de persistir check y durante evaluación; recuperar lease, reintentar evaluación idempotente y conservar cursores.
- Error de PostgreSQL, timeout y rollback de transacción: liberar conexiones/locks y no abrir/cerrar con evidencia parcial.
- Si se propone una migración aditiva para event/mixed o almacenamiento de políticas: validar preservación total, compatibilidad de lectura con el backend anterior, respaldo/restauración y rollback de código. No eliminar la evidencia nueva para hacer funcionar la reversión.
- Comparar con ventanas guardadas de 08/09/65 sin volver a ejecutar consultas reales: 08 sigue desconocido ante timeout; 09 requiere perfil temporal validado; 65 conserva sus positivos con sus límites.
- Verificar contratos con Windows r5: categorías, contadores, historial, autorización administrativa y lector Dev; navegación no ejecuta diagnósticos ni modifica estados.

## Carga y convivencia

Escenarios aislados: piloto de 3 DVR, lotes de 5/10 y 63/65; 304 canales y proyección explícita de futuros; 19/24 timeouts como caso 08; caída simultánea; respuesta lenta; programación/segmentos densos; paginación límite; renovación de caché y recuperación masiva.

Medir por tipo: scheduled_at, claimed_at, inicio real, fin, cola y duración separados; consultas lógicas y HTTP, checks útiles/parciales, cobertura por canal, pendientes, expirados/duplicados; conexiones, CPU/RAM, tamaños de evidencia e índices/WAL. No convertir tiempos de red en CPU ni asumir que menos consultas por abortar temprano significa mayor cobertura.

Conservar los límites operativos actuales. La nueva lectura de programación y los disparadores deben incluirse en el presupuesto; no omitir ese costo al comparar con la auditoría anterior. Validar que reloj, general y TCP/ICMP no sufran regresiones.

## Salida esperada

Informe con pruebas aprobadas/fallidas/omitidas y motivos; matriz modelo/firmware con ejemplos saneados; latencias y cobertura; falsos positivos/negativos; respaldo y reversión demostrados; lista de límites técnicos aún no verificables. No aprobar capacidad por una simulación ideal ni compatibilidad por el nombre de la familia.
