# Etapa 6.5.16 — Inventario de 65 sucursales y capacidad de diagnóstico

## Resultado y alcance

Se implementaron cambios locales. No se instaló ni inició el backend en Ubuntu, no se aplicaron migraciones allí, no se activó monitoreo real y no se modificó la instancia que monitorea la sucursal 22. Los ZIP aprobados 6.5.10 y 6.5.12 permanecen congelados: estos cambios requieren un paquete nuevo y revisión antes de desplegarse.

### Inventario y aplicación

- Nueva operación administrativa POST /api/inventory/branches, cuerpo exacto {"confirm":"REGISTER_BRANCHES_01_65"}. El botón «Registrar sucursales 01–65» exige autorización y confirmación. Agrega únicamente las sucursales faltantes, deshabilitadas; conserva nombres, habilitación, dispositivos e historial existentes. Repetirla no duplica datos. Nunca se ejecuta durante migraciones o arranque.
- Se reutilizan registro, edición, consulta, detección/reemplazo e historial por ID. Una sucursal puede tener varios DVR. Las IP efectivas se registran explícitamente; no se recorren ni contactan las IP predeterminadas. No se infieren modelos ni credenciales.
- Desactivar el monitoreo de un DVR conserva inventario y diagnósticos manuales. Un equipo reemplazado continúa accesible históricamente y no vuelve a monitorearse. No se añadió borrado destructivo.
- Los resultados de cámaras, HDD y grabaciones siguen separados. Las fechas del detalle de inventario y diagnóstico usan America/Asuncion, conservando UTC en base. El detalle informa si el DVR tiene monitoreo desactivado y la concurrencia local actual.

### Planificador

El despacho deja de esperar serialmente a que termine cada consulta: admite hasta dos diagnósticos simultáneos, con separación global de un segundo y diez segundos de espera inicial. El intervalo sigue siendo 900 segundos por defecto; el mínimo DVR sigue siendo 60 segundos. No hay cambios automáticos de habilitación, intervalos ya guardados, CPU o memoria systemd.

Antes de reservar cada trabajo se bloquea la fila de control global y, en una sentencia posterior con aislamiento READ COMMITTED, se cuentan los leases vigentes. El máximo de dos aplica entre instancias. Se conservan token de reserva, revisión de activación, lease de 60 segundos, bloqueo por dispositivo y los dos slots globales del servicio de diagnóstico, compartidos con solicitudes manuales. Pausa y cierre cancelan los trabajos locales. Un lease abandonado puede demorar el despacho hasta vencer; se prefiere esperar a duplicar consultas.

El heartbeat ahora es de un segundo: incrementa las lecturas de control aunque no haya diagnósticos. Debe medirse su costo en la base definitiva; no es una promesa de consumo despreciable. Manuales y grabaciones pueden ocupar los slots y posponer intentos automáticos. Persistencia, comprobaciones de seguridad y reglas de incidencias de dos fallas/dos recuperaciones permanecen vigentes. El programador nunca busca grabaciones automáticamente.

La simulación verifica 65 DVR y tres instancias, pero no mide CPU, red ni latencia reales. Como estimación, 65 trabajos de 20 segundos ocuparían unos 660 segundos con dos slots libres, más despacho y escrituras; timeouts repetidos, manuales o sobrecarga pueden superar los 15 minutos. Para 65 o más equipos deben vigilarse antigüedad, pendientes y duración antes de ampliar el piloto. No aumentar concurrencia sin medir.

### Otros equipos: preparación, no activación

El nuevo módulo pasivo backend/src/monitoring/light-probes.js prepara sondeos TCP para router (incluido un gateway registrado como router), computadora, teléfono IP, cámara e impresora. Exige inventario activo, IP/puerto exactos y aprobación del servidor; rechaza loopback/link-local y no recibe contraseñas. Solo abre/cierra TCP, no envía datos de aplicación, no usa DNS ni afirma salud física a partir de un puerto abierto.

Política propuesta: intervalo inicial 60 segundos, mínimo 30, timeout máximo 2 segundos, cero reintentos y presupuesto de cuatro sondas concurrentes. Ese presupuesto todavía NO constituye una cola implementada: el módulo no está conectado al programador, API, persistencia ni incidencias. No se ejecuta al importarlo. Integración administrativa de permisos, cola/cancelación, historial, reglas de incidentes y protocolos específicos requieren una etapa posterior. No se declara listo el monitoreo automático de todos los equipos informáticos.

## Conectividad real autorizada

Se reutilizó el script acotado de 6.5.15 por SSH con identidad fijada como lpsupp. Evidencia: connectivity-evidence.json; ejecutado para 6.5.16 el 03/11/2026 a las 19:59:11 UTC (16:59:11 Paraguay).

- Ruta desde Ubuntu por ens18, gateway 10.0.111.1; tracepath alcanzó únicamente el destino autorizado 172.168.165.8, cuatro saltos, PMTU 1400.
- TCP 80: conexión en 6,43 ms; GET / sin autenticación: HTTP 200 en 17 ms. No se guardó el HTML.
- TCP 443: conexión rechazada en 5,72 ms. ICMP sin respuesta; no se interpreta como caída.
- Cero solicitudes ISAPI, cero credenciales DVR, cero otros destinos, cero cambios de red o servicios.

HTTP 200 no confirma fabricante, autenticación, disco ni cámaras. No se ha demostrado HTTPS disponible en el DVR 65. Digest sobre HTTP no cifra imágenes, metadatos ni desafíos; SSH al servidor tampoco cifra el tramo servidor–DVR. Antes de usar credenciales reales hace falta HTTPS del equipo con CA verificada, o una solución de transporte/canal de administración cifrado aprobada y una aceptación documentada del riesgo residual. No se deshabilita TLS globalmente ni se autoriza automáticamente HTTP desde el cliente.

## Pruebas y compatibilidad

La suite completa se ejecuta con node backend/scripts/test-replacement.cjs: PostgreSQL temporal independiente, copia de código sin .env y transportes DVR simulados. Incluye backend, interfaz real en Edge, seguridad, reemplazo, grabaciones, HDD, persistencia, incidencias y notificaciones. Resultado final: **503 pruebas aprobadas, 0 fallidas y 0 omitidas: 367 backend y 136 escritorio**, incluida la interfaz real en Edge. Se registra en TEST-RESULTS.json.

Prueba nueva de escala: registro administrativo repetido 01–65; conservación de nombres/flags; múltiples DVR por sucursal; duplicados; diagnósticos individuales simulados para capacidades de 4, 8 y 16 canales; edición sin pérdida de historia; tres instancias limitadas a dos trabajos; pausa remota; 65 diagnósticos automáticos sin duplicados; desactivación y consulta manual posterior. Solo se habilitan fixtures dentro del esquema temporal, que se elimina al terminar.

Edge comprueba el botón real, 65 opciones de sucursal, repetición idempotente y ausencia de llamadas ISAPI al registrar sucursales. Las pruebas de la sonda liviana inyectan sockets simulados; no contactan equipos.

El laboratorio 6.5.6 conserva su backend 6.5.5 fijado por SHA: su prueba ahora construye una fixture temporal con la fuente aprobada y comprueba que el código actual sea rechazado. No se actualizan hashes ni se debilita el builder histórico.

El backend declara Node.js >=22 y usa Express, pg y parsing XML en JavaScript; no se añadió dependencia nativa ni componente Tauri al servidor Linux. Se conserva package-lock.json. Esto permite preparar Node.js 24, pero no sustituye una ejecución nativa de la versión nueva.

Entorno local de suite: Windows, Node.js 22.17.1 y PostgreSQL 18 temporal. La conectividad SSH utilizó Node.js 24 del Ubuntu, pero eso NO equivale a ejecutar toda la aplicación en Node.js 24/PostgreSQL 16. Siguen pendientes pruebas nativas autorizadas con la versión nueva antes del piloto de producción. Sin dependencias nuevas ni migraciones nuevas.

## Primer piloto real: condiciones y pasos

1. Revisar estos cambios y preparar otro paquete versionado; conservar ZIP/SHA de 6.5.10 y 6.5.12. No instalar el paquete anterior esperando estas funcionalidades.
2. Completar los pendientes de despliegue 6.5.12/6.5.13: DNS/certificados, permisos y custodias, restauración verificada, autenticación PostgreSQL exclusiva (PUBLIC CONNECT no es aislamiento suficiente), límites cgroup efectivos e I/O sobre LVM. Mantener las bases de Soporte IT intactas.
3. Preparar reglas nftables por UID del monitor y destino/puerto exactos. El perfil inicial solo permite loopback: no quitarlo ni permitir redes enteras para lograr conectividad. La autorización de aplicación y nftables son controles independientes. No depender de IPAddressAllow/SocketBindDeny cuando falta BPF_FRAMEWORK.
4. Resolver el transporte seguro al DVR 65 y documentar la aprobación específica del servidor. Aún faltan esa garantía y las credenciales del dispositivo; no enviarlas por chat ni incrustarlas en archivos del proyecto.
5. Instalar en una ventana autorizada con inventario vacío, monitoreo global deshabilitado y servicio inicialmente detenido/deshabilitado. Validar salud HTTPS/base/permisos sin consultas DVR. No ejecutar dos programadores reales sobre el mismo inventario: coordinar el corte con el backend actual, sin detenerlo durante esta etapa.
6. Desde la aplicación, registrar sucursales por acción explícita; detectar/registrar solo el DVR autorizado de la 65, usando el flujo administrativo y cifrado AES del servidor. Revisar modelo, canales y permiso antes de confirmar. «Verificar ahora» y «Verificar grabaciones» son acciones distintas. Conservar fecha/antigüedad y evidencia del primer resultado; ausencia de grabación por movimiento no es una falla.
7. Primero diagnóstico manual de un solo equipo. Solo con autorización posterior activar global, sucursal y DVR explícitamente, a 15 minutos. Observar dos ciclos, incidencias/recuperación, errores, antigüedad, DB/CPU/RAM/disco. Ampliar por lotes pequeños; no habilitar las 65 de golpe ni búsquedas automáticas de grabaciones.

Si hay problemas, pausar el programador, conservar historia y revertir únicamente el código a un release revisado y compatible. Esta etapa no altera esquema; no borrar datos ni tocar Soporte IT. El procedimiento de instalación/rollback detallado de 6.5.12 continúa vigente y necesita revisión antes de ejecutar.

## Archivos

Modificados: backend/src/monitoring/service.js; backend/src/inventory/service.js; backend/src/routes/inventory.js; frontend/index.html; frontend/js/inventory-app.js; frontend/js/monitoring-app.js; frontend/js/diagnostics-app.js; desktop/test/monitoring.test.js; desktop/test/inventory.test.js; desktop/test/replacement-e2e.test.js; backend/test/linux-native-lab.test.js; README.md.

Nuevos: backend/src/monitoring/light-probes.js; backend/test/light-probes.test.js; backend/test/monitoring-65.integration.test.js; este informe y sus evidencias en deployment/linux/production-6516/.

## Comandos locales de verificación

Desde C:\Proyectos\la-plata-it-monitor, con las dependencias ya instaladas:

```powershell
node --test backend/test/light-probes.test.js backend/test/monitoring.test.js backend/test/monitoring-persistence.test.js
node --test desktop/test/inventory.test.js desktop/test/monitoring.test.js
node backend/scripts/test-replacement.cjs
```

El último comando exige los binarios locales de PostgreSQL para crear su propia instancia temporal; no se debe apuntar a la base operativa. No usar los comandos de migración, arranque o activación en Ubuntu durante esta etapa.
