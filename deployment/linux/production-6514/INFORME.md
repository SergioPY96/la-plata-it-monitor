# Etapa 6.5.14 — capacidad65 sucursales y primera prueba desde Ubuntu

Fecha: 3 de noviembre de 2026. **Análisis y Fase A completados; producción y Fase B NO habilitadas.** No se implementa en esta etapa un motor nuevo de325 equipos ni se afirma tiempo real. Todos los componentes previstos permanecen en el Ubuntu existente; sin nuevaVM/disco/partición.

## 1. Prueba real autorizada — sucursal65

El usuario confirmó expresamente IP 172.168.165.8 y autorizó únicamente ruta, hasta 3pings y una conexión TCP a 80/443. Modelo DS-7104HGHI-M1/T, firmware V4.83.600 son antecedentes/inventario declarados, no identidad observada por ISAPI durante esta prueba.

Conexión SSH directa como lpsupp con huella previamente verificada; prueba a las 15:46:57 America/Asuncion (18:46:57 UTC), origen 10.0.111.140. No se instalaron herramientas ni archivos en Ubuntu. Script propio por stdin, sin privilegio root.

| Prueba | Resultado observado | Interpretación |
|---|---|---|
| Ruta | ens18,origen10.0.111.140,vía10.0.111.1 | Kernel conoce un next-hop; no demuestra que la VPN/retorno/ACL alcance al DVR |
| ICMP |1 paquete transmitido, 0 recibidos, 100% de pérdida; exit 1 | Dentro del límite de hasta 3; sin RTT medible. No prueba que el DVR esté apagado |
| TCP80 |1 conexión, timeout de 2002,51 ms | No se estableció TCP; ese tiempo es el plazo agotado, no latencia del DVR |
| TCP443 |1 conexión, timeout de 2001,75 ms | No se estableció TCP; no demuestra ausencia definitiva de HTTPS |
| HTTP/ISAPI |0 solicitudes, 0 bytes de aplicación enviados;sin credenciales DVR | Fase B no ejecutada |

Evidencia: connectivity-evidence-2026-11-03.json. No se escanearon otras IP/puertos ni se reintentó la caída. No se modifica el DVR, sus grabaciones o el monitor22.

**Bloqueo de red:** con esta evidencia Ubuntu aún no ha demostrado alcanzar el DVR. Solicitar al responsable de red revisión del camino/VPN/MPLS y retorno hacia 10.0.111.140, ACL entre origen y destino exactos y disponibilidad real del equipo. No cambiar rutas/NAT/firewall por esta tarea. La capacidad de la computadora anterior para acceder no demuestra la del servidor central. Tras corregir/confirmar el camino, otra prueba acotada requerirá autorización; no continuar intentando ni interpretar el timeout como incidencia automática real del sistema.

Fase B queda pendiente por dos razones: Fase A no satisfactoria y no existe autorización independiente de ISAPI/canal seguro. No se solicitan contraseñas DVR ni se leen almacenes existentes. Si solo funciona HTTP80, definir canal cifrado de administración y riesgo del último tramo antes de enviar credenciales. SSH al servidor no cifra por sí solo Ubuntu→DVR. Preferir HTTPS con certificado/CA aprobados. No se realiza digest/basic por HTTP ni descarga de video, búsqueda/stream de eventos o grabaciones ahora.

## 2. Qué soporta realmente el backend actual

Inspección local del código, sin modificarlo:

- monitoring/service.js: valor predeterminado de 900 s; API admite 60–86400 s. No acepta10/15/30s actualmente; la migración007 también impone mínimo60s. Cambiar solo un número en frontend no alcanza.
- Solo configura/despacha DVR activos Hikvision, con sucursal/dispositivo habilitados y permisos/credenciales válidos. registry.js contiene un solo adaptador hikvision_isapi. Las carpetas computers/routers/ip-phones/etc son placeholders, no monitores implementados.
- Heartbeat de 10 s, dispatchSpacing de 10 s global persistente y un runningPromise por proceso. Un servidor inicia como máximo un diagnóstico por10s y no solapa su propio trabajo. Claimtransactional/SKIPLOCKED, lease de 60 s, token/revisión global y advisorylocks evitan duplicados entre instancias/reinicios. No abrir procesos extra para eludir la serialización.
- diagnostics/service.js: como máximo2 slots ISAPI globales, incluyendo manual/automático, y lock por dispositivo. Deadline de 20 s diagnóstico,4 s por solicitud; un diagnóstico usa varias GET y fallback compatible acotado. ReautenticaciónDigest puede añadir solicitudes de transporte; un intento lógico no equivale a un paquete.
- Las búsquedas de grabaciones son manuales y tienen límites propios. No agregarlas al planificador ligero.
- Pool PostgreSQL máximo 5 y rol runtime con 5 conexiones. El diagnóstico mantiene cliente/lock durante I/O; abrir24 workers con ese diseño agotaría el pool/rol y competiría con guardia/administración. No aumentar cuotas o max_connections sin pruebas.
- Incidencias aplican2 fallas automáticas confirmadas y2 recuperaciones, con cursor/locks/eventos e idempotencia; autenticación/incompatibilidad/desconocido no son falla física. El evaluador actual está especializado en automatic_isapi y no resolverá por sí solo fallos genéricos TCP/ICMP.
- Dashboard consulta PostgreSQL cada 30 s, con backoff hasta 120 s, paginación y antigüedad. No es streaming ni inicia ISAPI; la frescura de datos depende del sondeo/cola, no de renderizar más rápido.
- Estado central persistente y leases están implementados en backend, independiente de Tauri. El perfil6512 de commissioning exigeempty/globalfalse/redloopback/APIreadonly: pasar a operación necesita una versión/política/autorización explícitas; no editar sus hashes para saltar controles.

**Conclusión:** inventariar325 equipos no demuestra capacidad para diagnosticarlos a10–30s. El motor actual no tiene los adaptadores, intervalo mínimo ni throughput para ese objetivo; hay trabajo funcional previo. No se modificó ese contrato ni esquema en esta etapa.

## 3. Inventario y protocolos — implementado vs futuro

| Equipo | Inventario actual | Diagnóstico actual | Evolución propuesta, sujeta a validación |
|---|---|---|---|
| DVRHikvision | dvr,IP/puerto/protocolo/capacidad explícitos | ISAPI manual/automático autorizado, HDD/señal, grabaciónmanual | Mantener adaptador/capacidades por firmware; separar liveness de diagnóstico completo |
| NVR | nvr admite esquema | No seleccionable por schedulerdvr actual | Adaptador/modelo y reglas propias antes de habilitar |
| CámarasdelDVR | dvr_channels por equipo/canal | Señal conocida y evidencia de grabación independiente | Reutilizar lectura porDVR; no325+cámaras IPsondeadas por defecto |
| CámaraIPindependiente | camera | Sin adaptador activo | ICMP/TCP/ONVIF/HTTPS solo si capacidad/destino/credenciales confirmados |
| Gateway | No hay tipo gateway separado | Sin adaptador ligero | Clasificar función gateway de router o migración nueva revisada; nunca descubrir .1 automáticamente |
| RouterTP-Link | router | Sin adaptador activo | ICMP/TCPservicio inventariado; SNMPv3/APIHTTPS únicamente si modelo/firmware lo admite |
| TeléfonoIP | ip_phone | Sin adaptador activo | Liveness ICMP/TCP; estadoSIP requiere protocolo/autorización específica, no hacer llamadas |
| Computadora | computer | Sin adaptador activo | Liveness no equivale a salud delSO; agente/API autenticada para diagnóstico avanzado, sin acceso remoto automático |
| Impresora | printer | Sin adaptador activo | Liveness/SNMPv3/HTTPS según capacidad |
| Otros | Sin tipo other genérico | No soportado automáticamente | Alta de tipos/contratos/adaptadores antes de ejecutar consultas |

Las terminaciones .1/.2/.5/.6/.8 son referencia de inventario, no lista de descubrimiento ni autorización. Cada equipo necesita IP/puerto/servicio y función reales. No asumir que todos respondenICMPni todoslosTPLink tienenSNMP. TCPabierto solo prueba aceptaciónTCP; ICMPnegativo no confirma falla física ni ausencia de video.

## 4. Simulación local, sin tráfico ni CPU del servidor

capacity-model.cjs/capacity-simulation.json: modelo determinista de una oleada, no benchmark. Sin red/SQL/esperas reales; servicio supuesto uniforme,0costeDB/CPU, sin reintentos ni pérdidaVPN y orden distribuido por sucursal. Por ello son escenarios optimistas, no garantías.

| Escenario | Resultado del modelo |
|---|---|
| Actual,65 DVR,diagnóstico200 ms,serial/tick10s | Oleada640,2s; soporta idealmente el período900s si todo es rápido |
| Actual,65 DVR,20 s por diagnóstico |1300s;solo45terminan antes900s. Ticks reales pueden empeorar el límite |
| Actual hipotético325 trabajos rápidos |3240,2s;solo3antes30s. Otros tipos ni siquiera son elegibles hoy |
| Propuesta ligera4 workers,tope12inicios/s,200 ms/sondeo |325terminan en27,2s,idealmente dentro30s |
| Misma propuesta con2 s con timeout generalizado |164s;solo57/325terminan antes30s |
|24 workers con2s y12inicios/s |29s en modelo, **NO propuesto para activar** con pool5/cotas actuales |

A30s se requieren10,833sondeos/s; a 10 s32,5/s. Con4 workers y2s cadauno la capacidad es2/s: no alcanza. La respuesta no es prometer detección instantánea ni aumentar automáticamente a24 workers; hay que controlar backpressure, disponibilidad de red, diferenciar sondeos y medir.

CPUQuota=25% equivale a 250 ms de CPU/s de una CPU; slice=50% equivale a media CPU, no la mitad de2CPU. Con325a 30 s, todo el presupuesto Node daría23msCPU/sondeo sin dejar nada para API/JSON/DB/guardia. Reservar50msCPU/s como supuesto deja18,46ms/sondeo. No se midió coste real en Node24/Linux. Un RTT bajo no prueba bajo CPU; SQL usaCPU fuera de la slice.

MemoryMax512 MiB/slice768 MiB se conservan. Los máximos individuales backend512+backup192+guard96+journal64 suman864 MiB; un pico simultáneo puede alcanzar el límite agregado. Proponer ventana de backup separada de carga, medirRSS/picos/GC/cgroups y mantener margen; no subirlos a ciegas en3,8 GiB. No se afirma capacidad para65 sitios por los3,2GiB libres observados en6513.

## 5. Propuesta progresiva de intervalos/concurrencia — no configurada

1. Mantener DVRcompleto15min inicialmente, en piloto1→2→5→10→65 equipos autorizados;2 slots ISAPI actuales, sin búsquedasautomáticas de grabación. Medir p50/p95/timeout/costeSQL y queueage antes de reducir a5min o1min.
2. Implementar cola separada de liveness, comenzar en60s con4 workers máximos,1porSucursal, plazos1–2s y topeglobal12inicios/s, jitter estable y sin ráfagas trasreinicio.30s es objetivo condicionado;10s no se aprueba como default de325 equipos.
3. Sin retryinmediato dentro del mismo ciclo; trasfallas, backoff30→60→120→300s con jitter y reintegro progresivo. No encolar infinitamente intervalos perdidos; conservar próxima ejecución y mostrar atrasos.
4. Leer/claimar en transacción corta con tokenfencing/idempotencia por dispositivo+sondeo, liberar pool antes de la red y persistir resultado en lote pequeño, sin retener conexiones durante timeout. Leases dimensionadas a deadline, revisión de habilitación/retirados y guardia entre operaciones; no reactivar equipos por reinicio.
5. Conexión caída:2 observaciones válidas consecutivas y 2 recuperaciones; errores de permiso/auth/TLS/desconocidos quedan aparte. Con30s y timeout2s, confirmar dosfallas puede tardar aproximadamente32–62s MÁS cola; UI30s añade retraso. No garantía instantánea.
6. Si se implementa correlación, una caída de gateway/WAN no debe crear decenas de falsasfallas físicas/HDD. Etiquetar dependencias como ruta/sinverificar y mantener pruebas independientes cuando corresponda; no inferir cámaras sin señal por falta de conexión alDVR.

Estos son requisitos de desarrollo futuro; no se cambia heartbeat, reglasSQL, cgroups, roles o cotas hoy. Un aumento de concurrencia/rate necesita pruebas nativas y propuesta autorizada antes de tocar límites.

## 6. PostgreSQL e historia

325 equipos a 30 s producen936.000 sondeos/día;15s1.872.000 y10s2.808.000. Escenarios de bytes efectivos por observación (heap+índices SUPUESTOS, sinWAL/backups):

| Intervalo | Suponiendo1 KiB/sondeo |30días |
|---|---|---|
|30s |0,893GiB/día |26,78 GiB |
|15s |1,785GiB/día |53,56 GiB |
|10s |2,678 GiB/día |80,34 GiB |

A30s,256Bdarían6,69GiB/30d y2KiB53,56 GiB/30d. No son mediciones de la tabla actual. Se debe medir bytes incluyendo índices/TOAST con fixtures y PG16; backups/WAL requieren espacio adicional. El presupuestoDB8 GiB y umbralstop6,8 GiB no admiten historia indefinida de todoslossondeos a1 KiB. No reducir reservas ni borrar historia sin política aprobada.

Un diagnóstico ISAPI crea fila padre, filas por canal y endpoint.65 DVR/15min son6240diagnósticos/día; con4canales y3endpoints sonaprox49.920filas/día;16canales y3endpoints124.800. Fallbackagrega filas. No confundir esos6240con toda la escritura.

Propuesta: mantener inventario/credenciales cifradas, último estado por dispositivo+tipo, observaciones ligeras separadas dechecksISAPI, incidencias/eventos y agregados por ventana. Retención de crudos propuesta corta (p.ej24–72h) y agregados mayores (p.ej30–90d) SOLO trasproyección/aceptación formal. Transiciones/incidencias/reemplazos no se borran; cualquier archivado/purga futura debe ser explícita, auditable y fuera de esta etapa. No purgar tablasexistentes para eludir el límite.

Ya existen devices_branch_idx,device_monitoring_due_idx,checks_device_time_idx,checks_channel_idx e índices de incidencias/notificaciones. Antes de añadir índices, medir planesconfixtures y filas; para nuevo flujo considerar índice(device_id,probe_type,observed_atDESC), parcialdecolaenabled/due, unicidad(device,probe,executiontoken) y particionado/BRIN por fecha si escala lo justifica. No crear índice por cada métricaJSON. No sumar escrituras de cada heartbeat como notificación; solo transición confirmada. Toda modificación sería migración NUEVA, jamás editar001–010.

Mantener base/roles exclusivos. El diagnóstico6513 observó4basesconPUBLICCONNECT: preparar reglasauth dirigidas a loginsnuevos para impedir acceso aotrasbases sin modificar lp_soporte/restauración. No se ejecutó SQL/migraciones en Ubuntu en6514; el usuario runtime y pool actuales siguen5.

## 7. Backend y panel pendientes

- Añadir contratos/adaptadores ligeros por protocolo y scheduler multiperfil, pausas independientes por sucursal/dispositivo, tokenfencing/locks/nextdue persistentes, métricas de cola/duración/resultado y límites configurables dentro de techos seguros.
- Separar señal, grabación, conectividad, dependenciaWAN y saludSO; no reciclar automatic_isapi como si comprobara todoslosprotocolos. Ampliar evaluador deincidencias y notificaciones por transiciones reales, sin duplicados.
- Estado actual y últimoresultado históricos separados; mostrar horaParaguay/antigüedad/expectedinterval y cola/backoff. El umbralactual deldashboard max(120,2*interval+30)s es demasiado permisivo para una etiqueta ligera de10–30s; definir frescura por sondatipo.
- Mantener lectura/paginación/sincronización delpanel desacopladas del sondeo. Inicio conpolling30s y backoff; reducir a5–10s o añadirSSE solo después de medir consultas/autorización/reconexión/eventID. Abrir panel nunca inicia ISAPI. Evitarper-client queries completas sobremillonesdechecks; últimoestado/contadores indexados.
- Registrar causa de caída y permisos, no actualizar todosloscanales a“sinvideo” si hay timeoutdelDVR. Conservar detección moderna/legacy y estado deHDD/eventos existentes.

## 8. Política de red y validaciones nativas

NETWORK-PROPOSAL.md contiene diseño porUID y conjuntos exactosIP/puerto, vacíos inicialmente, para una fase operativa futura. No se aplicó ni se añadió65alallowlist. El permiso de conectividad como lpsupp no equivale a autorización deISAPI ni a modificar nft. La políticaempty6512 seguiría bloqueando al servicio; cualquier transición necesita revisión/rootapproval/nuevoverificador, no desactivar controles para arrancar.

Continuar plan6513: cgroupsIO252:0 vs8:0 con prueba acotada/nuevaunidad/archivo y autorización previa; stagingrootprotegido (home0775nopermiteinstalsudo seguro), validaciónNFTconUID/sondasaprobadas, DNS/FQDN/certs/CA/SNI/syslog, guardia-stopseguro y backupCMS/restauración en PGtemporal propio del mismohost. No repetir652/656laboratorio ni crearVM; no llenar disco, OOM, cambiosLVM o tocar PGoperativo. Hoy no se ejecutaron esos cambios.

## 9. Plan de pruebas y requisitos antes de instalar

1. Resolver/verificar conectividad exacta65por el administrador de red; nuevaFase Aacotada tras autorización, sin otras sucursales. No es un problema que se solucione iniciando elbackend.
2. Aprobar canal seguro y Fase Bseparada, cuentaDVRconpermisoslectura y custodia cifrada. Identificar modelo/firmware, capacidades/HDD/canales/hora y consultas de grabación/eventos solo dentro del alcance aprobado; sin streampermanente, POSTdeconfiguración o descargas.
3. Datos ficticios:100/325/650jobs, latencias50/200/2000 ms, caídadegateway, cortesSQL, reinicios y dosinstancias; probar límites/pool/leases/staleness y no duplicación. El modelo actual es primeraaproximación, no sustituye ese ensayo completo.
4. En el mismoUbuntu y ventanaautorizada, prueba nativa aislada/conroles y clúster/directorio/puerto propios, CPU/RAM/I/O acotados y fixtureDVR; sin aplicar migraciones alclústerexistente. Validarshapes/historia/encriptación y restauración. Ninguna instal/startautorizadaahora.
5. Instalararchivos solo desde stagingrootaprobado; dejar servicio/timerinactive-disabled, globalfalse e inventariovacío. CrearDB/roles/migraciones/vhost/nft y primerstart son autorizaciones separadas. No importar credenciales del entornoactual.
6. Piloto real1→2→5→10 y luego65 sucursales tras métricas/aceptación, permisos y capacidad, sin dos motores activos sobre los mismos dispositivos. No modificar o detener instancia22 durante preparación; corte coordinado posterior si se autoriza.

## 10. Archivos, pruebas y límites de entrega

Creados: connectivity-phase-a.cjs y JSONde evidencia; capacity-model.cjs y capacity-simulation.json; NETWORK-PROPOSAL.md y este informe; prueba monitoring-capacity-model.test.js. Actualizado READMEraíz. Sin cambios funcionales de backend/frontend ni adaptadores/migraciones/configs; no nuevoZIP, cambios de6512, credenciales o push.

Cuatro pruebas delmodelo aprobadas: tasas/retención, cuello serial, pérdida de cadencia bajo timeouty validación deparámetros. Scriptsconnode --check. No se repite la suite integral por cambios solo de análisis/diagnóstico; las 482 pruebas previas no se presentan como benchmark nativo de 325 equipos. El modelo no abre sockets/SQL ni modifica el programador. La única red hacia sucursal fue la Fase A confirmada.

**Dictamen:** no se ha demostrado conectividadUbuntu→DVR65 ni capacidad prácticamente en tiempo real para325 equipos con el motoractual. Existe una base funcional de inventario y diagnósticoHikvision, pero se necesitan resolución de red, autorización/canal paraFase B, motorligero multiprotocolo, plan de almacenamiento y validaciones nativas antes delmonitoreo central de 65 sucursales. No se instaló ni activó nada.