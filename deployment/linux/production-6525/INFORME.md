# ETAPA 6.5.25 — Conexión HTTPS por IP Windows → Ubuntu

Implementación y pruebas: 04/11/2026. Cierre y comprobación posterior: 05/11/2026, 08:27 Paraguay. Proyecto: `C:\Proyectos\la-plata-it-monitor`. Servidor: `10.0.111.140`.

## Resultado

**La ventana Tauri real de Windows se conectó correctamente a `https://10.0.111.140:9443`, negoció TLS 1.3 y consultó el panel sin inicio de sesión interactivo, token administrativo ni errores de certificado.** No se usaron túneles, dominios DNS, proxies de pruebas o excepciones TLS. La URL quedó guardada en el perfil habitual del usuario y se comprobó la conexión automática al cerrar y volver a abrir la aplicación.

El backend sigue **active/running y enabled** mediante systemd, independiente de Windows. El monitoreo automático real permanece deshabilitado. Se conserva el piloto: 2 sucursales, 1 DVR registrado, 0 DVR monitoreados y ningún diagnóstico real ejecutado. No se registraron ni habilitaron dispositivos nuevos.

## Cambios realizados en Ubuntu

- Se emitió un certificado nuevo desde la CA interna local existente, con **SAN de tipo IP `10.0.111.140` y `127.0.0.1`**, EKU serverAuth y clave RSA3072. No contiene nombres DNS. Certificado y clave anteriores se conservaron en el expediente root-only de reversión.
- El backend escucha específicamente en **10.0.111.140:9443**, sin bind a 0.0.0.0 ni exposición general de interfaces. Se adaptaron la comprobación de salud y la guardia para validar esa identidad por IP. PostgreSQL sigue usando loopback127.0.0.1:5432.
- Se sustituyó atómicamente **solo la tabla nftables `inet laplata_monitor_pilot`**. El único cliente corporativo autorizado es **192.168.12.41**, confirmado expresamente por el usuario. Se mantienen las reglas de salida limitadas al UID del monitor y el bloqueo de destinos DVR. No se abrió ninguna subred ni se modificaron reglas globales, rutas o SSH.
- Una política protegida `clientAccess` define IP de escucha, puerto, interfaz, cliente exacto y permiso de lectura del panel. La identidad de esa política queda incluida en la autorización persistente y en el digest de configuración crítica. Su modificación requiere revisión administrativa; no existe una API cliente para conceder IP arbitrarias.
- Se actualizaron siete herramientas propias y el manifiesto del despliegue: **910 archivos verificados**. La autorización persistente conserva su UUID, queda activa en revisión4 y no tiene vencimiento administrativo. Continúan la guardia, atestación, controles de secretos, permisos, TLS, CPU/RAM/procesos e I/O.
- Se comprobó un respaldo cifrado nuevo después del cambio HTTPS, esperando la terminación efectiva del servicio. Las cuatro copias verificadas al cierre del 04/11 conservaron sus hashes anteriores; el temporizador diario continúa activo.

Antes de reemplazar archivos se registraron estado SQL, roles/ACL, rutas, reglas ajenas, configuraciones y hashes de respaldos. Los originales están en `/opt/la-plata-it-monitor-pilot/validation-6525/rollback/`, con inventario `ROLLBACK.json`, modos y propietarios. No se modificaron bases, roles, permisos SQL, migraciones, Nginx, Soporte IT o configuraciones del DVR65.

## Confianza y aplicación Windows

Se transfirieron exclusivamente los certificados **públicos** de CA y servidor. La CA se cotejó por SHA-256 a través de SSH con known_hosts estricto y se instaló en **Cert:\CurrentUser\Root**, después de que el usuario aceptara la confirmación nativa de Windows. No se instaló en LocalMachine ni se exportaron claves privadas.

| Dato | Valor |
| --- | --- |
| URL | https://10.0.111.140:9443 |
| Cliente autorizado | 192.168.12.41 |
| CA | La Plata IT Monitor Pilot Local CA |
| SHA-256 DER de CA | bd27f86b218605a23a48d9a78f7c0af537b63ff32570989d0ed5f1c38a550ebd |
| Thumbprint del almacén Windows | D3485FB1F505E638BD722EDE9943B5D447924F5B |
| SAN del certificado | IP:10.0.111.140, IP:127.0.0.1 |
| SHA-256 DER del servidor | e76f7093107e10e7941f2648f7298f055e741b99204143fc950f9c6e28f73431 |
| Certificado válido hasta | 02/02/2027 16:39:26 Paraguay |
| Renovación prevista antes de | 03/01/2027 |

La CA es la CA interna local del monitor, confiada por este usuario autorizado; no se declara desplegada por AD/GPO ni confiada automáticamente en otros equipos. `Trust-MonitorCA.ps1` y los certificados públicos quedan preparados para una distribución posterior autorizada y firmada si la política corporativa lo exige.

La aplicación conserva el diseño y abre la pestaña **Panel general** sin pantalla de inicio de sesión. Se separó el permiso de **lectura del panel** de los permisos administrativos: el backend exige conexión TLS real, IP remota y dirección local aprobadas y rechaza cabeceras de proxy para conceder esa lectura. El inventario informa esta capacidad al cliente. Las escrituras, diagnósticos y demás rutas administrativas siguen protegidas en el servidor; ocultar o deshabilitar botones no es el control de seguridad.

No se almacenó ningún token administrativo en Windows. Solo se conservó la URL pública del backend. El modo de desarrollo local sigue disponible para compatibilidad, pero **la operación centralizada no inicia ni utiliza el backend antiguo de localhost:3000**.

Se compiló y probó `desktop/src-tauri/target/debug/la-plata-it-monitor-desktop.exe` con recursos embebidos y `tauri/custom-protocol`: la señal nativa de desarrollo fue false y la política aplicada fue la de producción. Es un ejecutable de validación, no un instalador NSIS firmado. Después del ensayo se abrió normalmente, sin depuración remota. No se alteraron Rust, CSP ni validación TLS para conseguir la conexión.

## Pruebas realizadas

| Grupo | Aprobadas | Fallas / omisiones finales |
| --- | --- | --- |
| Backend completo con PostgreSQL temporal independiente | 397 | 0 / 0 |
| Escritorio completo e integraciones existentes | 137 | 0 / 0 |
| Ventana Tauri real contra Ubuntu por IP | 7 | 0 |
| TLS y seguridad desde Windows | 8 | 0 |
| API/HTTPS desde Ubuntu | 7 | 0 |

Las pruebas nativas comprobaron recursos embebidos y política de producción, panel con datos PostgreSQL sin token/login, rechazo de escritura sin autorización, detalle del DVR65 con edición/diagnóstico protegidos, desconexión real al detener solo el piloto, reconexión manual al recuperarlo y conservación de la URL al cerrar/abrir Tauri. La captura está en `evidence/tauri-https-ip.png` y el detalle en `evidence/native-ui.json`.

Se usó la validación estándar de Windows/WebView2 y también Invoke-RestMethod sin callbacks de excepción. Se rechazaron una CA no confiable, una identidad IP incorrecta y un origen CORS no autorizado. Desde el equipo permitido, escribir sin token devolvió 401, activar el programador 403 y diagnosticar sin transporte aprobado 503, antes de contactar el DVR. Una conexión desde un origen loopback no autorizado quedó bloqueada por nftables. No se probó desde otra computadora corporativa ni se abrió acceso para hacerlo.

Se cerró la aplicación y el panel continuó respondiendo. También se inyectó una caída exclusivamente en el proceso principal verificado del monitor: systemd lo recuperó en **37,261 segundos**, con HTTPS listo y programador deshabilitado. No se reinició Ubuntu ni ningún servicio ajeno.

Las pruebas automáticas usaron PostgreSQL temporal y respuestas simuladas; los diagnósticos y la base piloto no recibieron datos ficticios ni tráfico a DVR reales.

## Estado posterior comprobado el 05/11/2026

La consulta HTTPS directa desde Windows volvió a responder sin token administrativo. El runtime devolvió enabled=false, active=false y status=disabled. Por SSH de solo lectura se verificó:

- Backend active/running, enabled, PID 11447, mismo proceso desde el 04/11/2026 16:50:25 Paraguay; Restart=on-failure y NRestarts=1 correspondiente al ensayo controlado.
- Guardia ok=true, sin razones de bloqueo ni advertencias, con atestación reciente. Los límites siguen vigentes; no se declaran cuotas duras de directorio.
- PostgreSQL y Nginx activos. Sin cambios adicionales en Ubuntu durante la reanudación del trabajo.
- Backup.timer activo: LastTrigger 05/11/2026 02:31:03 y próxima ejecución observada 06/11/2026 02:31:46 Paraguay. Se comprobó el disparo del temporizador, sin afirmar un resultado nuevo de esa copia nocturna que no se consultó en esta revalidación.

Las evidencias originales del servidor son del 04/11 y permanecen intactas; `evidence/resume-check.json` y `evidence/resume-ssh.json` registran la comprobación posterior.

## Errores detectados y correcciones

La prueba inicial del paquete detectó que los verificadores históricos rechazaban cambios autorizados del cliente por comparación con 6.5.16. Se añadió procedencia explícita de los dos archivos cliente modificados, con hashes anterior/nuevo, conservando los manifiestos históricos y la validación estricta del resto de fuentes. Los paquetes ZIP aprobados 6510,6512,6517 y6518-r3 no cambiaron.

Una corrida inicial encontró contención de las pruebas PostgreSQL sobre el bloqueo compartido. El ejecutor pasó a secuenciar las pruebas backend, sin ampliar tiempos de producción ni debilitar los controles. La suite final completa pasó sin omisiones.

Se ajustaron aserciones del ensayo nativo: el contador esperado era un DVR, y las respuestas del perfil rechazadas antes de CORS se comprobaron mediante la API de Windows, en lugar de interpretar el bloqueo del navegador como un fallo TLS. El respaldo Type=exec se verificó después de terminar realmente el proceso, evitando una comprobación prematura del archivo. Los intentos iniciales no sustituyen los resultados finales satisfactorios.

La interrupción previa impidió completar el informe y extraer el manifiesto local; al reanudar se verificaron los 15 artefactos permitidos antes de documentarlos. No se repitieron instalación de CA, emisión de certificado, apertura de red o reinicios del servicio.

## Archivos y evidencias

- Frontend: `frontend/js/app.js`, `frontend/js/inventory-app.js` y `desktop/test/inventory.test.js`.
- Perfil Linux: `client-access.cjs` nuevo; `authorization.cjs`, `manual.cjs`, `entry.cjs`, `health.cjs` y `network.cjs` en `deployment/linux/production-6518/`.
- Generación/pruebas: builders Linux6517/6518 y exclusiones del paquete general, `verify-client-provenance.cjs` nuevo, ejecutor de pruebas, regresión del paquete, fixture de autorización y `backend/test/linux-client-https.test.js` nuevo.
- `deployment/linux/production-6525/`: payload de siete herramientas con manifiesto, scripts de ejecución única, prueba nativa y TLS, certificados públicos, instalación de confianza, evidencias, TEST-RESULTS.json, INTEGRITY.json y procedimiento de renovación/reversión.
- README actualizado. Sin dependencias nuevas ni migraciones nuevas.

Evidencias root-only: `/opt/la-plata-it-monitor-pilot/validation-6525`. ZIP recuperado: SHA-256 `57223e8c74e893938cdba9c93684bc54a89085cf7f8f56ae87dd492ee72eeb6a`, 16 entradas incluyendo manifiesto, 15 artefactos cotejados. No incluye claves, contraseñas, tokens o archivos de entorno. Payload ZIP: SHA-256 `00574e12273a70359d1550bf1f38a7050f95c20de4441005b56fd6858a292345`; no es un instalador general.

## Renovación, reversión y pendientes

El procedimiento está en [RENOVACION-REVERSION.md](RENOVACION-REVERSION.md). Renovar antes del 03/01/2027, con la misma CA cuando proceda, verificando SAN, cadena, vigencia y correspondencia de clave antes del reemplazo. Detener solo el monitor durante la ventana, preservar material previo y conceder una nueva revisión administrativa para el cambio crítico. No se instaló renovación automática ni se eliminó la parada por certificados vencidos.

La reversión restaura únicamente archivos inventariados y la tabla nft propia; conserva bases, historial, claves y respaldos. Deja el perfil anterior en loopback, por lo que requiere restaurar también la configuración de acceso del cliente. La retirada de confianza de Windows debe limitarse al thumbprint registrado y considerar sus dependencias. Se revisó y preparó la reversión; no se ejecutó sobre la instancia sana.

Para verificar desde este Windows:

```powershell
Invoke-RestMethod https://10.0.111.140:9443/api/health
Invoke-RestMethod https://10.0.111.140:9443/api/dashboard
```

Para ejecutar el cliente de validación:

```powershell
& 'C:\Proyectos\la-plata-it-monitor\desktop\src-tauri\target\debug\la-plata-it-monitor-desktop.exe'
```

Para recompilar en desarrollo, cerrar primero la ventana anterior y ejecutar `npm run desktop:dev` desde el proyecto; la URL guardada sigue siendo la central. No hace falta iniciar Node.js localmente.

Pendientes: renovar certificados a tiempo, autorizar individualmente cualquier otra computadora antes de distribuir confianza, mantener estable la IP del servidor y preparar aparte el instalador firmado. El ensayo de reinicio completo del host queda para una ventana autorizada. Los gestores genéricos de actualización de perfiles anteriores necesitan revisar su compatibilidad con este bind; usar el procedimiento específico de esta etapa para revertir. El transporte cifrado al DVR65 y la activación progresiva del monitoreo real siguen sujetos a sus validaciones y autorizaciones; **esta etapa no los habilita**.

No hubo push, cambios de DNS, exposición a Internet, migraciones en Ubuntu, cambios al DVR ni modificaciones de los sistemas conservados de Soporte IT.
