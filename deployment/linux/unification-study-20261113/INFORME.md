# Investigación de unificación de monitoreos

**13/11/2026, Paraguay. Solo investigación y simulaciones locales.** Se consultó Ubuntu por SSH, exclusivamente archivos de código y PostgreSQL con transacciones `READ ONLY` y plazo de 20 segundos. No se consultaron DVR, emitieron sesiones administrativas, modificaron intervalos, instalaron servicios, ejecutaron migraciones ni publicaron versiones. Solo se crearon archivos de este estudio.

## Conclusión

La primera optimización recomendable es **reutilizar identidad y capacidades verificadas**, manteniendo comprobaciones frescas de señal, HDD y reloj. No hace falta crear un nuevo motor ni juntar todos los diagnósticos para obtener el principal ahorro.

Con la configuración actual, el modelo calcula aproximadamente **35% menos operaciones lógicas ISAPI** con esas cachés. La coordinación posterior de reloj y diagnóstico podría reducir además **27% los trabajos de despacho**, sin reducir la cantidad de observaciones previstas. Son ahorros distintos: combinar un trabajo no elimina automáticamente sus consultas ni registros históricos.

No recomiendo una fusión monolítica inmediata. Puede empeorar la espera de otros trabajos bajo fallos, y requiere adaptar explícitamente reclamos, cancelación, persistencia y contadores por componente. Grabaciones y TCP/ICMP deben mantener ejecución independiente.

## 1. Versión y evidencia vigente

Ubuntu continúa en **6.5.42-camera-observations**, release `20261112T195116Z-c0e2ca8c`. El hash del programador desplegado es `d5df2f293a82e09f542e1eb71f4386908a36d491653e63c9d74610b04bb405f1`; coincide con el snapshot anterior al candidato global, no con el programador global local todavía sin desplegar. También se verificaron los hashes del servicio de diagnósticos y del adaptador principal.

La fotografía SQL de aproximadamente **14:50 Paraguay** confirma 48 DVR habilitados: 45 con diagnóstico de 15 minutos y tres de 5 minutos; una computadora TCP cada 15 minutos. Reloj: cinco minutos para los DVR. Grabaciones: solo 08 y 65, cada hora, período de 24 horas, por movimiento. No se utilizó el candidato global como si ya estuviera operativo.

Ventana móvil de 24 horas consultada:

| Trabajo principal | Ejecuciones | Duración media registrada | Operaciones lógicas registradas |
| --- | ---: | ---: | ---: |
| Diagnóstico DVR | 5160 | 372,4 ms | 25.772 intentos de endpoint |
| Reloj | 13.795 | 97,6 ms | Aproximadamente una lectura de hora por trabajo intentado |
| Grabaciones | 48 | 4485,2 ms | 403 intentos: 48 lecturas de hora y 355 búsquedas |
| TCP | 96 | 9,0 ms | Una conexión por sonda, sin ISAPI |

La suma orientativa ISAPI es **39.970 operaciones lógicas**. No son solicitudes HTTP físicas medidas: algunos intentos fallan antes de transmitir, y una consulta puede negociar Digest mediante una solicitud inicial y otra autenticada. No se capturaron paquetes ni cuerpos de respuestas reales. Las consultas consecutivas pertenecen a fotografías próximas, no a una contabilidad de red atómica.

## 2. Qué ya está unificado y qué se repite

| Función | Implementación actual | Duplicación u oportunidad |
| --- | --- | --- |
| Conexión, autenticación e identidad | `deviceInfo` al iniciar el diagnóstico general | La identidad completa se vuelve a pedir en cada ciclo. La comunicación fresca sí debe verificarse cada ciclo |
| Señal de cámaras | Una consulta de lista de canales por DVR, con alternativa | Ya agrupa las cámaras; no existe una consulta por cada cámara para señal |
| HDD | Almacenamiento dentro del mismo diagnóstico | Ya comparte trabajo con cámaras. No hay motivo para cachear su salud ni fusionar otro trabajador separado |
| Ruta moderna/legacy de canales | Siempre se prueba la moderna primero | Se guarda el método compatible en capacidades, pero no se usa para omitir la prueba fallida del ciclo siguiente |
| Eventos HDD | Intento de búsqueda histórica dentro del diagnóstico general | Se repite aun cuando continúa siendo incompatible. Puede evitarse con evidencia y TTL de compatibilidad, manteniendo No verificable |
| Fecha y zona horaria | Una sola lectura de `/ISAPI/System/time` | Fecha y zona ya salen de la misma consulta; no hay dos lecturas separadas que eliminar |
| Reloj frente al diagnóstico general | Vencimientos y trabajos separados en el mismo programador | Se pueden coordinar si ambos están vencidos, conservando sus cadencias y resultados |
| Hora para grabaciones | Nueva lectura de hora al comenzar la búsqueda | Potencial duplicado con reloj, pero su contexto temporal y perfil requieren especial cuidado |
| Señal en resultados de grabaciones | Ya reutiliza una observación guardada | No vuelve a consultar señal. Mantener su fecha; no tratarla como una observación nueva |
| Referencia NTP del servidor | Ya tiene caché de 30 segundos y recuperación compartida | No se ejecuta `timedatectl` una vez por DVR sin reutilización; no conviene retirar este control |
| Panel y Alertas Windows | GET a PostgreSQL, sin ISAPI | No duplican diagnósticos de DVR. Consolidar GET sería otra optimización, no se incluye en estos ahorros |

En las últimas 24 horas hubo **5153 intentos modernos de canales sin resultado utilizable**, 3137 incompatibles y 2016 de formato no reconocido, seguidos de **5153 lecturas legacy válidas**. El almacenamiento principal respondió normalmente 5153 veces. No aparecieron alternativas de almacenamiento repetidas exitosas que justifiquen otra gran reducción actual.

`deviceInfo` fue normal 5153 veces y falló siete. La búsqueda histórica HDD registró 5153 intentos incompatibles; eso no confirma normalidad del HDD ni que todas las alarmas de iVMS sean recuperables. No se propone habilitar la corrección local pendiente de eventos como parte de este estudio.

## 3. Propuesta concreta en dos etapas

### A. Reutilización de metadatos, sin cambiar el programador

1. **Identidad con TTL inicial de una hora.** Reutilizar modelo, firmware, fabricante y serie como metadatos fechados. Forzar actualización en alta/reemplazo, cambio de destino o credenciales, acción administrativa y respuestas contradictorias. Un cambio físico en la misma IP podría tardar hasta el TTL en identificarse: no se promete detección instantánea.
2. **Preferir el método de canales que tuvo éxito.** Si `video_inputs` es el método válido, consultarlo directamente. Reexaminar la alternativa moderna cada seis horas, tras cambiar firmware o si falla el método conocido. Un formato desconocido no se convierte en prueba de incompatibilidad permanente.
3. **Compatibilidad de eventos con TTL de seis horas.** Solo omitir reiteraciones cuando exista evidencia de función incompatible; nunca guardar como incompatibilidad un error de red, autenticación, TLS o una respuesta genérica inválida. Mantener No verificable y mostrar la fecha del último intento real.
4. **Conexión fresca mediante la consulta dinámica válida.** Leer canales o almacenamiento autenticados en el ciclo. No reutilizar `device.state=normal` ni `authenticated=true` de una identidad cacheada. HTTP recibido, autenticación correcta y salud de cada componente siguen siendo hechos diferentes.

Las claves de caché deben incluir dispositivo, destino/protocolo/puerto y revisiones relevantes de identidad, credenciales y autorización; no contraseñas. Cada solicitud real conserva revalidación de permisos, protección VPN/TLS y cancelación. No se propone cachear secretos ni eliminar las comprobaciones de seguridad.

`devices.capabilities` ya permite guardar evidencia de métodos. Una futura implementación deberá separar `last_probed_at`, TTL y `last_success_at` de la mera fecha del ciclo: usar la caché no puede renovar indefinidamente su propia vigencia. No se asume que todos los modelos comparten rutas o firmware.

### B. Ciclo coordinado con componentes independientes

Mantener un vencimiento de reloj cada 300 segundos. Cuando también venza diagnóstico general del mismo DVR, reclamar una ejecución coordinada: **medir y guardar reloj primero**, después consultar señal y HDD con presupuestos separados. Los turnos sin diagnóstico general hacen solo reloj.

La coordinación debe escalonarse por dispositivo; no alinear todas las sucursales al mismo segundo. El reloj no debe esperar al vencimiento general ni al resultado del HDD. No aumentar la cantidad de diagnósticos generales a cinco minutos por el hecho de medir reloj cada cinco.

El programador actual selecciona una clase por turno y `runClock` exige un reclamo de tipo reloj. Por tanto, no basta con llamar dos adaptadores desde un cron: hacen falta resultados por componente, vencimientos independientes, token/fencing y reanudación seguros. Debe revisarse el estado persistido y la restricción de `claimed_kind`; no prometo una fusión sin posible migración futura si se elige introducir una clase compuesta. Este estudio no modifica esquema alguno.

Antes de alinear fases se puede aprovechar únicamente trabajo ya vencido, sin esperar ni adelantar muestras artificialmente. La comparación temporal encontró, entre 5160 diagnósticos, solo 22 cercanos a reloj en un segundo, 218 en cinco, 910 en diez y 3011 en treinta segundos. **Cercanía no demuestra duplicación ni que ambos estuvieran vencidos al mismo tiempo.** El ahorro máximo requiere diseñar la alineación futura; no se obtiene automáticamente del historial actual.

## 4. Qué debe permanecer independiente

- **Grabaciones:** sus búsquedas, pistas, paginación y plazo de 45 segundos son mucho más costosos. Mantener intervalo de una hora, una búsqueda simultánea global y límites actuales. No meterlas en el ciclo corto de señal/HDD/reloj ni sustituir segmentos por un indicador `record`.
- **TCP/ICMP:** conservan método, puerto, autorización e intervalo por equipo. No convertir todos los dispositivos en ISAPI ni asumir que un TCP abierto demuestra grabación.
- **Eventos en vivo:** no hay un consumidor permanente de stream en la versión auditada. Una futura suscripción exige diseño separado de reconexión, deduplicación y carga; no se cuenta como ahorro de esta propuesta.
- **Guardián, backups, autorización y Windows:** permanecen independientes. No se reducen sus controles para ahorrar carga.

El reloj inicial de grabaciones tiene un ahorro máximo pequeño: **48 lecturas/día** actualmente, alrededor de 0,12% del total lógico. Recomiendo conservarlo inicialmente. Reutilizarlo requeriría una muestra prácticamente simultánea —por ejemplo, hasta dos segundos y validación del error temporal—, sus campos originales y RTT, destino coincidente y perfil horario validado. Una lectura de cinco minutos de antigüedad no sirve como hora actual de búsqueda. Si hay duda, consultar nuevamente.

Las grabaciones automáticas **ya buscan primero los intervalos recientes y detienen la exploración cuando confirman el segmento más reciente**, con paginación y límites por canal. No se presenta esa estrategia existente como una optimización nueva. Si en el futuro se habilita una consulta histórica HDD compatible, podría estudiarse un cursor de última búsqueda satisfactoria con solapamiento para eventos tardíos, en vez de repetir siempre 24 horas completas. Tendría que conservar paginación, recuperación tras reinicios y evidencia de completitud; hoy no se cuenta ese ahorro porque los intentos auditados resultaron incompatibles.

## 5. Cuánto podría ahorrarse

Estimación ideal sobre la ventana observada, sin fallos ni invalidaciones adicionales de caché:

| Medida | Operaciones actuales/día | Referencia tras optimizar | Ahorro lógico potencial |
| --- | ---: | ---: | ---: |
| Identidad cada hora, 48 DVR | 5160 | Hasta 1152 | 4008 |
| Prueba de ruta moderna cada seis horas | 5153 | Hasta 192 | 4961 |
| Reintento de eventos incompatibles cada seis horas | 5153 | Hasta 192 | 4961 |
| Total de esas medidas | — | — | Hasta **13.930**, aproximadamente **34,9%** de 39.970 |

Sin atribuir ningún ahorro de red a eventos HDD, identidad y ruta moderna representan hasta **8969 operaciones lógicas**, aproximadamente **22,4%**. Los intentos incompatibles pueden producirse en capas anteriores a HTTP; no se vende el ahorro de 13.930 como 13.930 paquetes o solicitudes físicas demostradas. La latencia acumulada de las rutas repetidas es evidencia de trabajo evitable, no una medida directa de CPU.

La unificación de trabajos, a igual frecuencia y en régimen alineado, daría:

| Escenario estable | Trabajos actuales/día | Coordinados/día | Reducción de despachos |
| --- | ---: | ---: | ---: |
| Actual: 45 DVR a 15 min, tres a 5 min; reloj a 5 min; dos grabaciones/h; una PC | 19.152 | 13.968 | **27,1%** |
| 65 DVR a 15 min; reloj a 5 min; grabaciones en los 65 cada hora; una PC | 26.616 | 20.376 | **23,4%** |
| Hipotético: 65 DVR a 5 min; reloj a 5 min; grabaciones en los 65 cada hora; una PC | 39.096 | 20.376 | **47,9%** |

Estos escenarios no habilitan más equipos ni cambian intervalos reales. Las 19.099 ejecuciones principales observadas en la ventana difieren del régimen ideal de 19.152 por el momento de las altas, fallos y variaciones temporales.

## 6. Simulaciones aisladas y efecto en la cola

`simulate.cjs` no importa la aplicación, no usa red ni PostgreSQL y trabaja en memoria. Compara tres tamaños/cadencias, con y sin optimización, bajo respuesta normal, trabajos lentos periódicos y timeouts generalizados: **18 variantes** de 24 horas simuladas. Comprueba que se conserva la cantidad prevista de observaciones de diagnóstico, reloj, grabación y TCP; también que no se eliminan las búsquedas de grabaciones ni las lecturas de hora.

Supuestos explícitos: fases ideales escalonadas en ambas variantes, dos cupos, un inicio por segundo, exclusión por dispositivo y una grabación simultánea; ocho búsquedas de segmentos por trabajo de grabaciones; latencias orientadas por la ventana real y **200 ms sintéticos** de preparación por trabajo. No se mide tráfico físico, CPU ni transacciones reales por este modelo. Un resultado programado no significa una comprobación satisfactoria.

| Escenario sin fallos | Lógicas ISAPI actuales → propuestas | Espera p95 actual → propuesta | Cola máxima actual → propuesta | Pendientes al cierre |
| --- | --- | --- | --- | --- |
| Actual 48 DVR | 40.176 → 26.160 (**−34,9%**) | 1 → 0 s | 2 → 1 | 0 en ambas |
| 65 DVR a 15 min | 63.960 → 47.320 (**−26,0%**) | 6 → 10 s | 7 → 6 | 0 en ambas |
| 65 DVR a 5 min, hipotético | 126.360 → 72.280 (**−42,8%**) | 2 → 10 s | 7 → 6 | 0 en ambas |

**Menos trabajos no implica menor espera para todos.** En los escenarios con 65 DVR, la propuesta mejora cantidad de consultas pero empeora la espera p95 global en este modelo. Con trabajos lentos aproximadamente cada diez ocurrencias, el p95 global pasa de 56/62 a 95 segundos, aunque la cola termina vacía. Esto exige prioridad y presupuesto por componente antes de aprobar la fusión.

En esos casos lentos no hubo intervalos de inicio de muestras de reloj mayores de 450 segundos; los máximos modelados fueron 324/320 segundos en los escenarios optimizados de 65 DVR. No demuestra que todas las lecturas sean válidas: aún deben cumplir RTT, referencia NTP y permisos. Con timeouts generalizados, ambas variantes acumulan miles de pendientes. Unificar no resuelve una caída general de red ni autoriza ampliar concurrencia.

Las operaciones compartidas siguen sujetas al límite global de dos trabajadores y al cupo único de grabaciones. El ciclo coordinado puede retener un cupo más tiempo al juntar componentes; deberá permitir guardar reloj sin esperar almacenamiento y cancelar cada observación de manera segura. No se propone bajar el pulso SQL de un segundo o fusionar lecturas Windows en esta etapa: esas cargas no desaparecen por reducir los trabajos DVR.

## 7. Alertas, confirmaciones e historial

- Mantener observaciones y estados separados para comunicación, señal, HDD, reloj, zona y grabación, con su propio instante, origen, calidad y firma de destino. Los metadatos cacheados se identifican como históricos.
- Una única respuesta nueva cuenta **una vez** para la confirmación correspondiente. No convertir sus diferentes campos, sus filas de detalle o una reutilización de caché en dos lecturas consecutivas.
- Mantener los dos fallos y dos éxitos automáticos exigidos por las reglas generales. La lectura de reloj de un turno sin diagnóstico no debe acelerar de forma implícita las incidencias de conexión de un DVR configurado a quince minutos.
- Preservar la separación reloj/zona y la ventana máxima de 450 segundos entre lecturas válidas. No corregir la hora del DVR ni inferir zona a partir de un supuesto.
- La falla de HDD no invalida una lectura de reloj ya confirmada; el fallo del reloj no se convierte en daño de HDD ni ausencia de grabaciones. Guardar los componentes válidos aunque otro falle.
- Preservar la excepción de eventos HDD explícitos: deduplicación por huella y evidencia de recuperación, no cierre por `status=ok` aislado.
- Mantener política por movimiento: sin segmentos no equivale a una falla. No reemplazar búsquedas por señal de cámaras ni por salud del disco.
- Reutilizar evaluadores, cursores y unicidad actuales. Una fusión de despacho puede seguir creando los registros lógicos de reloj y diagnóstico y sus detalles: **no se proyecta una reducción proporcional de filas de `checks` ni de todas las escrituras SQL**.

No son necesarias alertas nuevas para este estudio. En una implementación futura, registrar cada componente debe ser atómico respecto de su propia incidencia y evitar que un rollback de almacenamiento borre una observación de reloj ya aceptada.

## 8. Recomendación y criterio para implementar posteriormente

**Primera entrega propuesta:** identidad de una hora, preferencia del endpoint válido y revalidación de capacidades de seis horas, manteniendo programador y frecuencias. Es el cambio de menor alcance y evita las consultas repetidas más evidentes. Cachear compatibilidad no significa cachear disponibilidad, seguridad o salud. Medir peticiones físicas, latencia y aciertos de caché antes y después.

**Segunda entrega, condicionada:** coordinación de reloj y diagnóstico cuando sus vencimientos coinciden, con lectura prioritaria de reloj, fases por dispositivo, presupuestos separados y observaciones independientes. Exigir ensayos del reclamo compuesto, reinicio en mitad de ciclo, pausa/revocación durante cada componente y rollback de persistencia. La variante que empeore las garantías de reloj o recuperación no debe desplegarse, aunque ahorre trabajos.

**Mantener independiente:** búsquedas de grabaciones, sondeos TCP/ICMP, tareas del servicio y lecturas de Windows. Considerar reutilizar la hora de grabaciones solo después, por su ahorro marginal y mayor sensibilidad.

Antes de implementar: acordar la tolerancia de antigüedad de identidad; definir invalidaciones y visibilidad de la última consulta real; reproducir fixtures de los modelos existentes; medir escenarios de firmware antiguo/moderno, cambio físico, autenticación fallida, respuestas malformadas y red lenta; confirmar igualdad de incidencias e historial frente a la versión actual. Si se alteran reclamos persistidos, revisar expresamente las migraciones necesarias en un entorno aislado.

**Estado final:** propuesta investigada, cuantificada y simulada. Ningún cambio de aplicación, configuración, frecuencia, PostgreSQL operativo o DVR fue aplicado. El candidato de intervalo global de la etapa anterior permanece fuera del backend operativo y no se desplegó como parte de esta tarea.
