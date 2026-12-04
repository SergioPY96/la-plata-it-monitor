# Evaluación de nuevas frecuencias de monitoreo

11/11/2026. Mediciones iniciales: 17:10–17:11 de Paraguay. **No se modificaron intervalos ni se desplegó una versión nueva. La propuesta completa no supera todavía la validación de admisión con el programador actual.**

## Estado real y recursos

Consulta de lectura desde Ubuntu:

- 65 sucursales registradas; equipos activos registrados en 26 de ellas.
- 27 dispositivos activos en inventario: 26 DVR y otro equipo. De ellos están habilitados **25 DVR y 1 equipo TCP**; el restante DVR no se habilitó.
- Diagnóstico de los 25 DVR: 900 segundos. Equipo TCP habilitado: 900 segundos.
- Reloj/zona: agenda independiente fija de 900 segundos.
- Grabaciones: dos DVR habilitados, sucursales 08 y 65, **3.600 segundos**, período consultado 24 horas. Otro registro de grabaciones está deshabilitado. Pasarlas a 900 segundos sería un aumento de frecuencia por cuatro, no conservar el valor actualmente configurado. Intervalo de ejecución y período histórico consultado son parámetros diferentes.
- Actualización visual: 30 segundos, mantenida.

Ubuntu informa 2 CPU lógicas, 3,82 GiB de RAM total y aproximadamente 3,20 GiB disponible, 63,93 GiB de disco disponible y carga media de un minuto de 0,15. Backend: aproximadamente 51 MiB, 11 tareas y ningún reinicio por fallo.

Límites efectivos leídos en cgroups v2, sin modificarlos:

| Ámbito | CPU | Memoria | Procesos/tareas | I/O |
|---|---|---|---|---|
| Backend | 25% de **una** CPU (`25000 100000`) | 512 MiB | 128 | Hereda del padre |
| Slice piloto | 50% de una CPU | 768 MiB | 192 | Dispositivo 8:0: lectura 20 MB/s, escritura 10 MB/s, 500/250 IOPS |

`io.max` vacío en el servicio no significa ausencia de límites: se comprobó el límite heredado del slice padre. PostgreSQL y los demás servicios no se modificaron. La baja carga actual no certifica por sí sola una carga futura distinta.

## Duraciones observadas, últimas 24 horas

| Tipo | Muestras | Media | P95 | Máximo |
|---|---:|---:|---:|---:|
| ISAPI general | 2.121 | 0,340 s | 1,231 s | 4,380 s |
| Reloj/zona | 2.121 | 0,103 s | 0,188 s | 4,042 s |
| Grabaciones | 48 | 2,406 s | 4,613 s | 5,540 s |
| TCP | 96 | 0,010 s | 0,0425 s | 0,069 s |

El diagnóstico general registra una media de 4,14 intentos lógicos, máximo cinco; grabaciones, 9,56 y máximo 16 en la muestra. Estos contadores no son capturas de tráfico: un método no propagado puede figurar como intento no compatible sin enviar una solicitud, y HTTP Digest puede requerir un desafío y una solicitud autenticada. No se cuentan como equivalentes a paquetes HTTP.

No se añadieron pruebas ISAPI contra DVR reales durante esta evaluación; se utilizaron las observaciones existentes del monitoreo autorizado.

## Por qué no basta cambiar los números

1. **Conectividad del DVR, cámaras y HDD se comprueban en el mismo trabajo ISAPI.** Un dispositivo tiene un `check_method` y una agenda general; cambiarlo a TCP elimina ese trabajo ISAPI, no crea una segunda agenda paralela. Poner todo a tres minutos aumentaría también cámaras/HDD; ponerlo a cinco incumpliría la propuesta de conectividad a tres.
2. **El reloj está fijado a 15 minutos en el código y en su presentación/validación de continuidad.** Cambiar `device_monitoring.interval_seconds` no altera esa agenda. Una nueva política debe mantener coherentes el intervalo, la antigüedad admisible y los mensajes, conservando dos lecturas nuevas y verificables.
3. **Despacho global limitado a un trabajo por segundo**, además de la concurrencia global dos y el bloqueo por dispositivo. No se eliminó ni aceleró ese control.
4. **Solo una búsqueda de grabaciones puede estar en curso**, compartiendo las dos plazas globales. Cada búsqueda automática tiene un plazo de 45 segundos, hasta 64 búsquedas y límites de páginas/canal. No se incrementaron esos presupuestos.

## Admisión para 65 sucursales

Se preparó un evaluador local sin red ni escrituras de base (`admission.cjs`) para calcular demanda y ocupación. Modelo propuesto: un trabajo liviano de conectividad cada 180 s, un diagnóstico combinado de cámaras/HDD cada 300 s, un trabajo de reloj cada 300 s y grabaciones cada 900 s. **Ese modelo separado aún no es una implementación del programador.**

| Escenario | Trabajos por hora | Capacidad actual de despacho | Resultado |
|---|---:|---:|---|
| 65 DVR, incluidas grabaciones en todos | 3.120 | 3.600 | Cabe en tasa media, ocupa 86,7% del despacho; pendiente implementar agendas separadas |
| 65 DVR + una computadora por sucursal | **4.420** | **3.600** | **No cabe, incluso con respuestas instantáneas** |

Para 65 DVR solos, aplicar las duraciones P95 observadas da aproximadamente 32,8% de ocupación combinada de las dos plazas y 33,3% de la plaza serial de grabaciones. Es una **proyección analítica de duraciones**, no un benchmark nativo de CPU, PostgreSQL o red.

El modelo también comprueba los plazos admitidos por el código: TCP 1,5 s, diagnóstico general 20 s, reloj 10 s, grabaciones 45 s. Si las 65 búsquedas de grabaciones ocupasen 45 s, requerirían **2.925 segundos por cada período de 900 segundos**, es decir **3,25 veces** la capacidad serial. Los límites impedirían consultas simultáneas excesivas, pero no permitirían mantener los intervalos propuestos. No se afirma que ese sea el comportamiento normal observado; es una prueba de admisión ante búsquedas prolongadas permitidas por la implementación actual.

El indicador de reserva del 20% incluido en el evaluador es un criterio propuesto de planificación, **no un nuevo requisito del guardián**. La decisión de no aplicar no depende solo de ese margen: existen incompatibilidad funcional de agendas y escenarios con demanda superior a límites duros.

Varios DVR, routers, teléfonos y computadoras por sucursal incrementan esa demanda; el número de sucursales por sí solo no limita el número de trabajos. No se habilitaron dispositivos adicionales para simular capacidad.

## Almacenamiento e historial

La base ocupa aproximadamente 40 MB. La relación `checks`, con sus índices, ocupa 27.820.032 bytes para 45.442 filas; se registraron 26.331 filas en las últimas 24 horas.

La tasa no depende solo del número de DVR: cada diagnóstico también guarda comprobaciones por canal. Como escenario de dimensionamiento, 65 DVR de 16 canales, diagnóstico/reloj cada cinco minutos, conectividad cada tres y grabaciones cada quince producirían aproximadamente **374.400 filas diarias** antes de otros equipos. Aplicar el promedio actual de 612 bytes por fila daría unos **6,4 GiB por 30 días solo para checks e índices**. No es una predicción exacta: depende del tamaño del payload, canales, compresión y tipos de comprobación; no incluye WAL, temporales, otros historiales ni respaldos.

Los 65 GiB aproximadamente disponibles no justifican borrar historial ni afirmar almacenamiento ilimitado. Antes de una ampliación permanente deben verificarse presupuestos de WAL y respaldos y una política explícita de retención/archivo. No se alteraron datos ni respaldos durante esta revisión.

## Pruebas realizadas

- Evaluador de admisión: **4 pruebas aprobadas**. Comprueban también el rechazo de escenarios que exceden límites; no significan que el perfil nuevo haya sido aprobado.
- Ensayo con PostgreSQL temporal, credenciales ficticias y DVR simulados: **42 pruebas backend aprobadas**, 0 fallidas y 0 omitidas. Incluye 65 sucursales, múltiples instancias, concurrencia global dos, cancelación, ausencia de duplicados, persistencia y doble confirmación/recuperación de reloj.
- Interfaz de reloj y monitoreo en ese entorno: **17 pruebas aprobadas**, sin fallos.

El ensayo ejercita las garantías del programador existente; **no certifica una implementación de agendas 3/5/15 que todavía no existe**. No se hizo una prueba de carga en producción. El clúster temporal local se detuvo y limpió; no se utilizaron bases operativas.

Archivos: `load.json`, `host.json`, `database.json`, `cgroup.json`, `cgroup-ancestry.json`, `assessment.json`, `capacity-tests.log`, `isolated-tests.log`, `admission.cjs` y `backend/test/cadence-capacity.test.js`.

## Cambios necesarios antes de activar el perfil

1. Separar conectividad liviana del diagnóstico de cámaras/HDD de un mismo DVR, reutilizando el destino autorizado exacto y validándolo en cada solicitud. No cambiar ISAPI por TCP para simular esa separación.
2. Hacer configurables los cinco minutos de reloj con la misma doble confirmación, fechas, zona Paraguay y frescura coherente. Resultados fallidos deben seguir sin probar recuperación.
3. Dimensionar el despacho para el inventario completo y reservar capacidad para trabajos livianos. Evaluar cualquier ajuste de espaciado bajo los cgroups existentes, manteniendo concurrencia dos y bloqueos entre instancias.
4. Presupuestar búsquedas de grabaciones por tiempo/consultas, escalonar trabajos y reanudar cobertura parcial sin afirmar búsquedas completas. No reducir límites de seguridad ni aumentar páginas para ocultar saturación.
5. Probar el perfil implementado con 65 sucursales y múltiples dispositivos, latencias, timeouts, fallos y reinicios en un entorno nativo aislado. Validar CPU, memoria, SQL, crecimiento de colas y cobertura, además de los cálculos de tasa.
6. Solo después, empaquetar un cambio exclusivo de cadencias con integridad, respaldo y reversión, sin incorporar accidentalmente las correcciones HDD aún no aprobadas para despliegue. Activación gradual sobre equipos ya autorizados; no habilitar las 65 sucursales automáticamente.

Si se valida ese perfil, los tiempos normales de confirmación serían aproximadamente 3–6 minutos para conectividad y 5–10 minutos para cámaras/HDD/reloj, más despacho y hasta un refresco visual de 30 s. No hay recuperación confirmada cuando faltan lecturas verificables.

## Estado final

**No se aplicó la propuesta a Ubuntu ni Windows**, porque no se pudo certificar su seguridad y cumplimiento para el inventario completo con la arquitectura actual. No se cambiaron intervalos, autorizaciones, credenciales, reglas de concurrencia, configuraciones de DVR ni historial. Backend y guardián continuaron activos.

La RAM y la carga observada no indican que haga falta otra instancia para el inventario actual. Los primeros problemas a resolver son la separación de agendas, el presupuesto de despacho y la cola de grabaciones. No se justifica ampliar concurrencia o debilitar protecciones como sustituto de ese trabajo.
