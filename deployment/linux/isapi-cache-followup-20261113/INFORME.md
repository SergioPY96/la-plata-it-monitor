# Seguimiento de 6.5.42-isapi-cache — evaluación preliminar

## Conclusión

**Todavía no existe una ventana de 24 horas de esta versión.** Ubuntu confirma despliegue el **13/11/2026 a las 15:19:04 de Paraguay**. La fotografía SQL se tomó a las **15:33:24**, con **14 minutos y 20 segundos** de funcionamiento. Las primeras 24 horas se completarán el **14/11/2026 a las 15:19:04**, si no se reemplaza antes la versión.

El backend está estable y el ahorro de consultas se confirma en los ciclos con caché cargada. La evidencia disponible **no permite aprobar una ampliación general a cinco minutos**: faltan renovación real de cachés, recuperaciones posteriores al despliegue, una ventana representativa y el piloto 01–05, que **no está activado**. No se modificaron intervalos ni se activó ese piloto durante esta auditoría.

## Alcance y método

- SSH directo autorizado, consultas SQL bajo `REPEATABLE READ READ ONLY` y límite de 15 segundos por sentencia.
- Lecturas de systemd, journal, manifiesto y hashes. Sin ejecutar el actualizador, detener servicios ni modificar PostgreSQL, Nginx, nftables o los DVR.
- Una petición HTTPS GET a `/api/health` desde Windows, validando el certificado mediante la confianza normal de Windows. No se iniciaron diagnósticos manuales ni tráfico adicional a DVR.
- Solo se crearon archivos locales de auditoría en esta carpeta. No se ejecutaron pruebas de carga, migraciones ni cambios de configuración. No se realizó push.
- Release instalada: `20261113T181818Z-0f63879f`, revisión 18, `6.5.42-isapi-cache`; los tres hashes desplegados coinciden con el recibo nativo aprobado. PostgreSQL conserva 19 migraciones.

Ventanas de igual duración:

| Ventana | Inicio Paraguay | Fin Paraguay |
| --- | --- | --- |
| Antes | 13/11/2026 15:04:44 | 13/11/2026 15:19:04 |
| Después | 13/11/2026 15:19:04 | 13/11/2026 15:33:24 |

Los segundos exactos están en `EVIDENCIA.json`. Igual duración no significa igual composición: hubo 40 DVR distintos con diagnóstico en la ventana previa y 48 en la posterior. El inicio del backend y la distribución de vencimientos influyen en esta muestra corta.

## Consultas y duración del diagnóstico general

**Unidad de operaciones: intentos lógicos registrados en `checks.details.attempts`.** No son paquetes de red ni el total de intercambios HTTP Digest. No se interpreta que una tarea de reloj sin ese arreglo haya realizado cero peticiones: usa otro contrato de registro.

| Métrica del diagnóstico general automático | Antes | Después |
| --- | ---: | ---: |
| Diagnósticos terminados | 44 | 54 |
| DVR distintos | 40 | 48 |
| Consultas lógicas | 220 | 248 |
| Consultas por diagnóstico | 5,00 | 4,59 |
| Duración promedio | 305,52 ms | 365,41 ms |
| p95 de duración | 537,55 ms | 908,65 ms |
| Diagnósticos con error | 0 | 1 |
| Resultados críticos | 10 | 11 |

La reducción bruta normalizada es **8,15% por diagnóstico**, pero no se puede atribuir íntegramente a caché: un timeout terminó tras una sola petición. El total de consultas subió **12,73%** en estas ventanas, donde también aumentó el número de trabajos. No se declara una reducción del total operativo de 24 horas.

El promedio global subió **19,6%** y el p95 **69,0%**. Es un resultado inicial desfavorable en latencia agregada, con predominio de lecturas frías y un timeout; esta muestra no permite identificar por sí sola una regresión causada por caché ni afirmar una mejora global de tiempos.

Separación posterior:

| Estado de caché | Diagnósticos | Consultas | Media | p95 | Errores |
| --- | ---: | ---: | ---: | ---: | ---: |
| Fría o invalidada | 48 | 236 | 389,40 ms | 1.064,35 ms | 1 |
| Identidad/ruta/eventos reutilizados | 6 | 12 | 173,50 ms | 197,75 ms | 0 |

Los seis ciclos calientes corresponden a **07, 17 y 35**, los tres DVR ya configurados a cinco minutos. En esa misma cohorte, la ventana anterior contiene siete diagnósticos: **5 consultas por trabajo**, media **298,14 ms**, p95 **396,50 ms**, sin errores. Los seis posteriores usan **2 consultas por trabajo**, sin errores: **60% menos consultas por ciclo caliente**. Son 18 peticiones evitadas frente a seis ciclos equivalentes de cinco peticiones, no una medición de ahorro diario.

La simulación anterior de 65 DVR produjo 57,8% de ahorro del diagnóstico general en 24 horas virtuales. **No se presenta ese porcentaje como resultado real de esta auditoría.**

## Otras tareas, cola y errores

| Trabajo en la ventana posterior | Terminados | Media | p95 | Observación |
| --- | ---: | ---: | ---: | --- |
| Fecha/zona horaria | 144 | 152,81 ms | 179,90 ms | 2 resultados desconocidos por timeout |
| Grabaciones | 2 | 1.804,50 ms | 1.858,05 ms | Sin errores; 14 intentos lógicos registrados |
| TCP | 1 | 6,00 ms | 6,00 ms | Sin errores |

No hubo grabaciones automáticas en la ventana previa equivalente, por su fase horaria; no es posible comparar sus tiempos con esta muestra. No se observaron trabajos ICMP en estas ventanas.

Fotografía de cola a las 15:33:24:

- **0 diagnósticos generales vencidos**, 0 relojes vencidos y 0 grabaciones habilitadas vencidas.
- **0 leases activos y 0 leases vencidos sin liberar** en ese instante.
- Los 201 trabajos padres observados estaban finalizados. Un trabajo `completed` significa ejecución finalizada; no garantiza que el DVR esté sano.
- La fotografía anterior de las 15:27:13 también tenía cero trabajos generales y horarios vencidos. Son puntos de observación; no existe aquí una serie continua que pruebe ausencia de picos durante todo el período.

El único error general fue un **timeout en la sucursal 30**, conservado como `no_connection`. Su consulta horaria ya había fallado a las 15:14, antes del despliegue. En la ventana posterior también tuvo dos lecturas horarias no verificables. No se sustituyeron esos errores por evidencia sana de caché y no se hicieron reintentos manuales para esta auditoría.

## Incidencias y evidencia fresca

- Se conservan **19 incidencias automáticas activas**: 18 de señal y una de reloj. **Cero duplicados** por problema, dispositivo y canal.
- Después del despliegue se registraron 17 observaciones de persistencia de falla de señal y tres de reloj. No hubo aperturas ni recuperaciones nuevas en la ventana examinada. Esos eventos repetidos son historial de observaciones, no nuevas incidencias.
- Los seis diagnósticos con caché cargada consultaron **canales y HDD nuevamente**, con tiempos de petición dentro del intervalo de la nueva comprobación y autenticación confirmada en el ciclo.
- En la sucursal **35**, canal **04**, permanece `no_video` y resultado crítico en ambas lecturas calientes; los canales 01–03 mantienen señal.
- En la sucursal **17** se mantuvo señal en sus cuatro canales.
- En la sucursal **07**, la señal continúa no verificable. Sus tres incidencias anteriores permanecen abiertas, con rachas de éxito/falla en cero; un resultado desconocido no las cierra por sí solo.
- La revisión del código conserva la confirmación por dos observaciones automáticas consecutivas de falla o éxito, las condiciones especiales de eventos HDD y la separación entre reloj y zona horaria.

En las 24 horas previas al corte se encuentran recuperaciones históricas: una de conexión, ocho de señal, una de reloj y doce de zona horaria. **Son anteriores a esta versión**, porque no hay recuperaciones en la ventana posterior. No acreditan una recuperación real con caché activa. Las pruebas aisladas del despliegue cubrieron ese comportamiento, pero su validación operativa posterior permanece pendiente. No se provocaron fallas ni se cerraron incidencias para fabricar evidencia.

## Vencimiento y renovación de cachés

| Caché | Vencimiento previsto | Evidencia real disponible |
| --- | --- | --- |
| Identidad | 1 hora | Seis aciertos; fechas originales conservadas; cero timestamps inválidos o fuera de vigencia |
| Ruta de canales | 6 horas | Se reutilizó `video_inputs` sin repetir el sondeo moderno incompatible; siempre se consultaron los canales |
| Incompatibilidad de eventos HDD | 6 horas | Seis omisiones controladas, conservando fecha del intento original y estado no verificable |

Ninguna omisión de eventos fue presentada como búsqueda completa ni como ausencia confirmada de fallas. Las cachés se guardan como metadatos; no se reutilizan estados antiguos de cámaras o discos como comprobaciones nuevas.

**No ha vencido todavía una caché de una hora ni de seis horas en producción desde esta promoción.** Las pruebas previas de TTL utilizaron reloj virtual y no sustituyen la observación solicitada. La primera renovación de identidad podrá verse después de las 16:19 del 13/11, según el último dato de cada DVR y su siguiente ciclo. La primera reevaluación de compatibilidad podrá aparecer después de las 21:19, con el mismo condicionamiento. Las fechas no son un compromiso de ejecución a un segundo exacto.

## Backend, guardián y HTTPS

- Backend **active/running**, habilitado, PID **391422**, mismo proceso desde las 15:19:01; **cero reinicios automáticos**.
- Sin paradas del backend ni mensajes de fallo detectados en el journal consultado desde la promoción. No se calcula un SLA de 24 horas con esta observación parcial.
- Guardián habilitado y activo; **11 finalizaciones satisfactorias** registradas en la ventana. Última ejecución de la fotografía: 15:32:24, `Result=success`, `ExecMainStatus=0`. Su estado `inactive/dead` entre ejecuciones corresponde al servicio de una sola ejecución, no a un guardián averiado.
- Temporizador de respaldos activo y habilitado; no se ejecutaron respaldos ni restauraciones durante esta auditoría.
- Memoria del backend: **44,8 MiB**, 11 tareas y 8,36 segundos de CPU acumulados desde el arranque. Carga del host a 1/5/15 minutos: **0,22 / 0,20 / 0,22**. No hay una ventana homogénea de CPU anterior para calcular su ahorro.
- Desde Windows, `/api/health` respondió `ok` a las **15:36:41**, en 138 ms, mediante HTTPS y validación de confianza normal. Esta ruta es un indicador de disponibilidad HTTP, no un diagnóstico completo de PostgreSQL. La conexión PostgreSQL se comprobó mediante las consultas de lectura.

## Piloto de cinco minutos de sucursales 01–05

**No está aplicado.** Los cinco DVR están activos y habilitados, pero el diagnóstico general conserva **900 segundos**. El reloj separado de 300 segundos no equivale a un diagnóstico general de cinco minutos.

| Sucursal | Intervalo general configurado | Comprobaciones últimas 24 h, incluyendo versión anterior | Separación media | Último resultado del trabajo |
| --- | --- | ---: | ---: | --- |
| 01 | 15 min | 95 | 901,06 s | Completado |
| 02 | 15 min | 96 | 900,99 s | Completado |
| 03 | 15 min | 96 | 900,95 s | Completado |
| 04 | 15 min | 96 | 901,02 s | Completado |
| 05 | 15 min | 96 | 901,03 s | Completado |

Los máximos de separación fueron de 901,98 a 906,80 segundos, sin evidencia de un piloto a 300 segundos. No hay cambios administrativos de configuración en la ventana posterior. El estado coincide con el informe previo: el piloto 01–05 estaba propuesto y no ejecutado.

Configuración operativa conservada: **45 DVR a 15 minutos, tres a cinco minutos (07, 17 y 35)**, una computadora TCP a 15 minutos; reloj DVR a cinco minutos y grabaciones habilitadas en 08 y 65 a 60 minutos. Control global existente habilitado, revisión 1, sin alteración por esta auditoría.

## Capacidad y decisión para ampliar

La suma de duración registrada de los 201 trabajos padres fue 45,351 segundos en 860,038 segundos observados. Frente a dos cupos, da aproximadamente **2,64% de ocupación de esos cupos**. Es una aproximación del tiempo de diagnóstico; no mide CPU, uso completo de PostgreSQL ni la cola de todas las aplicaciones del host.

El ahorro de peticiones no reduce el número de trabajos programados. Como referencia aritmética, manteniendo las habilitaciones actuales:

| Escenario | General/h | Reloj/h | Grabaciones/h | TCP/h | Total aproximado/h |
| --- | ---: | ---: | ---: | ---: | ---: |
| Actual: 48 DVR, 45 a 15 min y 3 a 5 min | 216 | 576 | 2 | 4 | 798 |
| Piloto 01–05 a 5 min, sin cambiar el resto | 256 | 576 | 2 | 4 | 838 |
| Los 48 DVR actuales a 5 min | 576 | 576 | 2 | 4 | 1.158 |
| 65 DVR a 5 min, grabaciones solo en los dos actuales | 780 | 780 | 2 | 4 | 1.566 |

Son tasas nominales, no órdenes de activación ni una prueba de carga. Agregar grabaciones a otros DVR incrementaría ese presupuesto; cada trabajo puede producir cantidades muy distintas de solicitudes. La concurrencia de dos, los bloqueos por dispositivo y los límites de tiempo siguen siendo necesarios ante equipos lentos o una caída de red.

**Dictamen:** la base técnica y las primeras mediciones favorecen un piloto gradual, pero **la validación de 24 horas y del piloto 01–05 está pendiente**. No se considera demostrada todavía la capacidad de cinco minutos generales para 65 locales. Antes de una ampliación corresponde:

1. Repetir esta evaluación después del 14/11/2026 a las 15:19:04, confirmando versión vigente y las primeras 24 horas exactas.
2. Comprobar renovaciones de 1 y 6 horas sin extensión indefinida, pérdida de seguridad ni aumento sostenido de errores.
3. Evaluar media/p95 por cohortes comparables y distinguir problemas de red como el de sucursal 30.
4. Obtener evidencia de recuperaciones reales, cuando ocurran, sin forzarlas ni cerrar casos desconocidos.
5. Activar el piloto 01–05 únicamente en una tarea posterior autorizada, conservando el mapa de intervalos previos; observar varios ciclos y cola antes de proponer lotes adicionales.

No se programó una ejecución futura ni se realizó esa activación. El informe no otorga una aprobación operativa adicional.

## Evidencia y reproducción

- `EVIDENCIA.json`: ventanas, métricas SQL, cachés, configuración, systemd y lifecycle resumido sin mensajes sensibles.
- `SUPLEMENTO.json`: cohorte caliente comparable, estados frescos por canal, incidencias e historial agregado.
- `CALCULOS.json`: cálculos derivados reproducibles.
- `HTTPS.json`: comprobación real desde Windows.
- `collect.py` y `supplement.sql`: colectores de lectura; no se instalaron en Ubuntu. El SQL suplementario utiliza las variables psql `deployed` y `cutoff` de esta fotografía.
- `SHA256.json`: hashes de los archivos locales de este informe.

Para repetir la colección, ejecutar `collect.py` por entrada estándar de `sudo python3` en la sesión SSH autorizada; no requiere copiar código del proyecto al servidor. El colector limita la ventana posterior a las primeras 24 horas y construye una ventana anterior de igual duración. Solo lee la base `laplata_monitor_pilot`, las unidades del monitor y su manifiesto. Su salida `FOLLOWUP=` contiene JSON comprimido/base64, no secretos. No debe confundirse ese formato con cifrado.

No se copiaron credenciales ni claves, no se modificó código del backend o Windows y no se actualizaron artefactos de despliegue anteriores. Las consultas no cambian la configuración; los diagnósticos automáticos existentes continuaron ejecutándose durante la auditoría.
