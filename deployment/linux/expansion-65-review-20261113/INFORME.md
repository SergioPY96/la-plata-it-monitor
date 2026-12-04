# Incorporación progresiva de DVR — revisión de solo lectura

Fotografía principal: **13/11/2026 15:58:18, Paraguay**. Complemento: 16:03:24. Servidor `10.0.111.140`, release `6.5.42-isapi-cache`.

## Resultado y recomendación

Hay **65 sucursales registradas**, **48 con DVR registrado y habilitado** y **17 sin DVR registrado**. Se puede continuar preparando la incorporación individual desde la aplicación, comenzando con diagnósticos generales de **15 minutos** y validaciones por equipo. La capacidad estimada favorece una incorporación gradual; no demuestra que todos los DVR faltantes sean accesibles ni justifica una activación masiva.

Recomiendo separar dos operaciones: primero completar el inventario autorizado a quince minutos; después validar y ejecutar, con autorización específica, el piloto 01–05 a cinco minutos. No se activó ninguna de ellas durante esta revisión.

## Inventario

| Grupo | Sucursales | DVR | Intervalo general actual |
| --- | --- | ---: | --- |
| Registradas y habilitadas, cinco minutos | **07, 17, 35** | 3 | 300 segundos |
| Registradas y habilitadas, quince minutos | **01–06, 08–16, 18–34, 36–45, 61, 64, 65** | 45 | 900 segundos |
| Sin DVR registrado | **46–60, 62, 63** | 0 registrados en 17 sucursales | No aplica |

Cada sucursal actualmente tiene un DVR, pero el esquema y las operaciones admiten varios. Un total de 65 sucursales no implica un máximo de 65 dispositivos.

El detalle **sucursal por sucursal**, con ID, modelo, IP, intervalo y fecha del diagnóstico, está en [INVENTARIO.md](INVENTARIO.md). [INVENTARIO.csv](INVENTARIO.csv) incluye además nombre, ciclo de vida, programación independiente de grabaciones y estado administrativo de autorización.

Las IP de las sucursales faltantes aparecen únicamente como **propuestas sin verificar**, tomadas de `branches.default_dvr_ip`: `172.168.(100 + sucursal).8`. No se contactaron esas direcciones, no se confirmó la existencia física de los equipos y no se autorizaron destinos nuevos. Las excepciones y un segundo DVR requieren su dirección real, sin reutilizar automáticamente la del primero.

### Configuración y últimas observaciones

- Los 48 DVR están activos en inventario, con sucursal y dispositivo habilitados, credenciales configuradas y destino gestionado en estado `active`.
- Las últimas verificaciones almacenadas de los 48 registran comunicación normal y autenticación confirmada. Esto es evidencia fechada, **no una prueba nueva ni una garantía de disponibilidad actual**.
- El resultado general guardado se distribuye en **23 `ok`, 16 `warning` y nueve `critical`**. Comunicación confirmada no equivale a HDD/cámaras saludables; las advertencias tampoco deben presentarse como fallas físicas confirmadas.
- Capacidades registradas: 37 DVR de cuatro canales, diez de ocho y uno de dieciséis. La suma de capacidades configuradas es 244 canales; no se afirma que sean 244 cámaras presentes o con señal.
- Hay 48 destinos gestionados activos con protección registrada `vpn`, sin solicitudes de autorización pendientes. Esta lectura verifica el estado del control, no vuelve a certificar el cifrado de las redes.
- Hay 46 incorporaciones con estado `ready`; 01 y 65 son registros anteriores sin fila de incorporación automática. Eso no los vuelve incompletos: ambos están habilitados y tienen diagnóstico guardado autenticado.
- Existen permisos ISAPI manuales coincidentes para 47 DVR. El 65 conserva el camino de autorización anterior y una verificación autenticada correcta; **la ausencia de esa fila manual no se interpreta como ausencia de toda autorización**. No se modificó ese permiso.
- Otros equipos: una computadora habilitada en sucursal 65, con TCP cada 900 segundos. No hay routers, gateways, teléfonos u otros tipos registrados en esta fotografía.

## Nuevos DVR y optimización ISAPI

Se verificó el código efectivamente instalado, sin ejecutar servicios auxiliares ni diagnósticos:

1. El servicio de diagnóstico obtiene `capabilities.isapi_cache` del DVR seleccionado y genera `cacheBinding` con destino autorizado, datos registrados, revisión de credenciales y CA.
2. Un DVR nuevo, sin caché, realiza lecturas frescas. Después de una comprobación autorizada guarda sus propios metadatos; no hereda identidad, compatibilidad, canales ni evidencia del equipo de otra sucursal.
3. Identidad: una hora. Preferencia de ruta compatible y eventos HDD explícitamente incompatibles: seis horas. La aplicación de estas reglas no depende de una lista de los 48 IDs actuales.
4. Cámaras y HDD siguen consultándose nuevamente en cada diagnóstico. Fecha/zona horaria mantienen su lectura independiente cada cinco minutos; la caché no reemplaza evidencias para doble confirmación.
5. Autorizaciones, protección de transporte y credenciales continúan validándose antes de las peticiones reales. Un error de red, autenticación o formato no se convierte en compatibilidad negativa ni en recuperación.
6. El diagnóstico manual omite las cachés, de modo que su duración y cantidad de consultas no deben compararse sin más con las del automático caliente.

Los hashes de los tres archivos de la optimización coinciden con los aprobados en las pruebas nativas. Los 48 DVR ya tienen estructura de caché almacenada. **No se registró un DVR nuevo después de desplegar esta versión**: la integración del nuevo alta se confirma por revisión del flujo y las pruebas aisladas anteriores, no por inventar un alta real durante esta auditoría.

### Registro y monitoreo no son lo mismo

El flujo existente admite detectar, previsualizar y confirmar un DVR con credenciales cifradas. La incorporación automática requiere `auto_monitor=true` explícito; el trabajador de incorporación valida seguridad y, cuando corresponde, habilita ese DVR a **900 segundos**. Habilitar la sucursal también depende de confirmación explícita y sus condiciones. No cambia el control global ni establece grabaciones horarias en todos los nuevos equipos.

No conviene agregar un DVR real como una simple fila manual de inventario esperando que eso otorgue permisos ISAPI: debe completarse la autorización del destino y el procedimiento de detección/registro correspondiente. El alta no crea por sí sola un canal cifrado ni prueba conectividad de redes aún no autorizadas.

## Capacidad actual y proyección hasta 65 DVR

### Lecturas de las últimas 24 horas

Este período incluye mayormente la versión anterior: **no es la auditoría de las primeras 24 horas completas de caché**, que todavía no terminó.

| Trabajo | Cantidad | Media | p95 | Errores / no verificables |
| --- | ---: | ---: | ---: | --- |
| General ISAPI | 5.170 | 368,66 ms | 1.262 ms | 8 errores |
| Reloj/zona horaria | 13.808 | 98,26 ms | 184,65 ms | 11 desconocidos |
| Grabaciones | 48 | 4.360,67 ms | 12.100,70 ms | 2 errores |
| TCP | 96 | 9,21 ms | 35,25 ms | 0 errores |

Los dos errores de grabación corresponden al DVR 08: un timeout y una falta de conexión anteriores al despliegue de caché. Se preservan; no se interpretan como ausencia de grabaciones ni como fallas físicas.

Fotografía de cola: **cero trabajos generales, horarios o de grabaciones vencidos; cero leases activos o vencidos**. Backend `active/running`, habilitado y sin reinicios automáticos; guardián activo, última ejecución satisfactoria. Memoria del backend: aproximadamente 47,1 MiB, 11 tareas. Carga del host 0,08 / 0,20 / 0,19, memoria disponible aproximada 3,05 GiB. Son muestras, no un historial continuo de recursos.

### Límites conservados

- Dos verificaciones concurrentes como máximo, con leases/bloqueos PostgreSQL y exclusión por dispositivo; los diagnósticos manuales también respetan sus cupos y bloqueo del DVR.
- Separación de arranques de aproximadamente un segundo y selección por vencimiento.
- Máximo una búsqueda automática de grabaciones simultánea; el dispositivo ocupado no se comprueba paralelamente.
- Conexiones PostgreSQL agrupadas en un pool configurado de cinco; no se mantiene una conexión por DVR. La lectura complementaria encontró una sesión del monitor ociosa, sin evidencia de agotamiento en ese instante. Esto no prueba ausencia histórica de espera del pool.
- Se mantienen límites systemd de CPU 25%, RAM 512 MiB y 128 tareas del backend. No se elevaron recursos ni concurrencia para este análisis.

Las grabaciones y el reloj conservan programación independiente, pero **comparten capacidad del programador y bloqueos por DVR**. Por eso una reducción del intervalo general debe considerar esos trabajos, no solo las peticiones de canales y HDD.

### Proyección conservadora

Se reutilizó localmente la función matemática del candidato existente de intervalos globales, sin ejecutar su programador ni llamar a una base. Duración presupuestada por tipo: **(p95 / 1.000 + 0,2 segundos) × 1,5**, con dos cupos y 3,3 segundos presupuestados por sonda TCP/ICMP adicional.

Las estimaciones siguientes conservan los actuales tres DVR de cinco minutos. Para los 17 faltantes se supone hipotéticamente un DVR por sucursal, con los mismos presupuestos; su rendimiento real puede ser diferente.

| Escenario propuesto | General/h | Reloj/h | Grabaciones/h | TCP/h | Total trabajos/h | Ocupación estimada de dos cupos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Configuración actual | 216 | 576 | 2 | 4 | 798 | 11,89% |
| Actual + piloto 01–05 a 5 min | 256 | 576 | 2 | 4 | 838 | 13,11% |
| 65 DVR, nuevos a 15 min | 284 | 780 | 2 | 4 | 1.070 | 15,60% |
| 65 DVR + piloto 01–05 a 5 min | 324 | 780 | 2 | 4 | 1.110 | 16,81% |
| 65 DVR con general a 5 min | 780 | 780 | 2 | 4 | 1.566 | 30,70% |
| Estrés futuro: 65 a 5 min y grabaciones horarias en 65 | 780 | 780 | 65 | 4 | 1.629 | 46,85% |

Los dos últimos escenarios **no están autorizados ni implementados por esta revisión**. El escenario de estrés queda cerca del margen conservador del 50% utilizado por el candidato, y extrapola grabaciones medidas solamente en 08 y 65; no demuestra el comportamiento de 65 modelos. No se asigna ningún ahorro adicional supuesto a las nuevas cachés para mejorar artificialmente la proyección.

Los números son trabajos, no solicitudes HTTP ni porcentaje de CPU. Un trabajo de grabaciones puede paginar muchas consultas; un fallo generalizado de red puede consumir los plazos máximos de muchos equipos. La ocupación real no crecerá necesariamente de forma lineal. El registro de varios DVR por sucursal o de nuevos dispositivos TCP/ICMP exige recalcular este presupuesto.

PostgreSQL tampoco recibe una sola fila por trabajo: el diagnóstico general registra el resultado padre, observaciones de canales e intentos de endpoints, además de incidencias y metadatos. La caché reduce intentos y sus filas asociadas, pero una frecuencia general de cinco minutos triplica los ciclos de los DVR que hoy están a quince. El crecimiento de historial depende de los canales y la retención; esta revisión no midió bytes por día ni autoriza cambios de retención. Corresponde incluir esa medición en la validación previa a una ampliación general, sin eliminar históricos para conseguir margen.

## Mejoras propuestas para Dispositivos

**Solo diseño de funcionamiento; no se modificó Windows ni el frontend.**

1. Resumen compacto: **sucursales con DVR 48/65**, **sin DVR 17**, **DVR habilitados 48** y distribución **5 min: 3 / 15 min: 45**. Mantener separados el número de sucursales y el de equipos para admitir múltiples DVR.
2. Vista de las 65 sucursales, incluso las vacías. `Sin DVR registrado` debe distinguirse de `DVR fuera de línea`, `Monitoreo deshabilitado` y `Sin verificar`.
3. Filas expandibles por sucursal con DVR, modelo, IP/puerto, autorización del destino, monitoreo habilitado, intervalo general, última comprobación y antigüedad. Mostrar reloj y grabaciones como programas separados para evitar confundir el reloj de cinco minutos con el diagnóstico completo.
4. Filtros: con/sin DVR, habilitados/deshabilitados, cinco/quince minutos, autorización pendiente, registro incompleto y última observación problemática. Preservar los últimos datos ante errores y marcarlos como desactualizados.
5. Acción `Agregar DVR` por sucursal, con IP **propuesta editable** para el primer DVR. Un segundo equipo exige su IP exacta, sin duplicar el actual. Mantener detección, previsualización y confirmación; mostrar cuándo la autorización está pendiente de sincronizarse y permitir continuar solo cuando esté aplicada.
6. Mostrar estados claros del alta: destino autorizado, transporte aprobado, credenciales configuradas, detección validada y monitoreo configurado. No exponer usuario/contraseña ni mostrar `Listo` basándose únicamente en que exista una fila.
7. Conservar autorización administrativa real para escrituras. Una selección visual o un botón oculto no reemplaza los controles del backend.
8. Separar `Registrar` de `Activar monitoreo`, con alcance y confirmación explícitos. Conservar al nuevo equipo a quince minutos cuando se apruebe su incorporación inicial; no aplicarle automáticamente un futuro intervalo global de cinco minutos.

El selector global de 5/10/15 minutos y lotes sigue **solo en el candidato local**: `global-interval.js` **no está instalado en el release operativo**. No debe anunciarse al usuario como función ya desplegada. Su publicación futura requiere el procedimiento protegido y validación de capacidad vigentes; agregar DVR individualmente no necesita desplegar ese candidato.

## Propuesta de incorporación segura

### Completar las sucursales faltantes

1. Confirmar con el responsable de cada sucursal IP exacta, puerto, modelo si se conoce y el transporte cifrado/autorizado aplicable. Un patrón de IP o una ruta VPN registrada para otra sucursal no autoriza todos los destinos.
2. Autorizar únicamente ese destino desde el procedimiento administrativo de la aplicación y esperar sincronización del servidor. No abrir subredes ni puertos generales.
3. Ejecutar una detección individual autorizada, comprobar identidad y capacidades, y confirmar el alta con credenciales cifradas exclusivamente en Ubuntu. No repetir automáticamente autenticaciones rechazadas.
4. Registrar sin activar si falta alguna condición. Si se aprueba monitoreo, completar la incorporación a quince minutos y mantener las grabaciones automáticas deshabilitadas salvo aprobación separada.
5. Trabajar en lotes de **hasta tres nuevos DVR**, con al menos dos ciclos generales completos a quince minutos por lote antes de incorporar el siguiente; revisar cola, errores y resto de tareas. No hacer todas las detecciones al mismo tiempo.
6. Orden sugerido, modificable según disponibilidad confirmada: **46–48; 49–51; 52–54; 55–57; 58–60; 62–63**. Es un orden de trabajo, no una lista de IP verificadas ni una instrucción de escaneo.
7. Si aumenta sostenidamente la cola, se repiten errores de autorización o faltan evidencias confiables, no continuar el lote siguiente. Preservar los equipos ya monitorizados y el historial; no subir concurrencia ni relajar seguridad para terminar el alta.

### Ampliar posteriormente los cinco minutos

- Las sucursales **01–05 siguen a 900 segundos**. No existe un piloto de cinco minutos activo en ese grupo.
- Completar primero la auditoría real de 24 horas de caché y sus renovaciones de 1/6 horas. Debe separar cada DVR y caché fría/caliente, como se dejó preparado en `../isapi-cache-audit-24h/`.
- Después, autorizar específicamente el piloto 01–05, conservando sus intervalos previos y distribuyendo vencimientos. El resto permanece sin cambios.
- Mantener reloj en **300 segundos**, grabaciones de 08/65 en **3.600 segundos**, sus políticas de movimiento y los intervalos TCP/ICMP. Mantener doble confirmación, historial e incidencias independientes.
- Observar varios ciclos y una ventana de una hora antes de proponer otro lote. No cambiar simultáneamente la frecuencia general y la de grabaciones ni incorporar más equipos durante esa medición.
- Como criterio conservador propuesto para detener lotes posteriores: más de dos trabajos vencidos o más de 30 segundos de atraso durante varias observaciones, aumento persistente de errores o saturación de recursos. Pausar la **ampliación**, no desactivar el monitoreo existente. Estos criterios no se instalaron como políticas nuevas.
- Conservar reversión por DVR al intervalo previo, respetando ediciones individuales posteriores; no eliminar incidencias ni evidencia al revertir programación.

## Estado final y archivos

No se modificaron Ubuntu, configuraciones, intervalos, autorizaciones, base de datos ni DVR. No se ejecutaron altas, pruebas de disponibilidad nuevas, carga, migraciones, reinicios o despliegues. Se cerró SSH y se invalidó la autorización sudo de la sesión. No se realizó push.

Archivos locales creados en esta carpeta:

- `INFORME.md`: este análisis y propuesta.
- `INVENTARIO.md` y `INVENTARIO.csv`: las 65 sucursales y el detalle de cada DVR.
- `EVIDENCIA.json` y `COMPLEMENTO.json`: consultas SQL de lectura y metadatos de código/systemd; no contienen contraseñas, claves AES ni números de serie.
- `CAPACIDAD.json`: escenarios y supuestos calculados.
- `collect.py`: recopilación por entrada estándar, no instalado en Ubuntu.
- `analyze.cjs`: cálculo y exportación exclusivamente local; puede repetirse con `node deployment/linux/expansion-65-review-20261113/analyze.cjs`.
- `SHA256.json`: integridad de los archivos del informe.

La comprobación local valida consistencia del inventario y la aritmética. No se declara como nueva prueba de carga ni como autorización para ampliar automáticamente los dispositivos.
